// Spector.js opt-in WebGL diagnostic workflow CLI.
// Dev-only: automates headless WebGL draw call capture and generates diagnostic traces.
// Usage:
//   bun tools/spector-capture.ts [--url http://localhost:41060/?spector=1] [--out tests/output/spector-capture.json] [--json]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { chromium } from 'playwright-core';

interface SpectorCaptureOptions {
  url: string | null;
  out: string;
  json: boolean;
  help: boolean;
}

function parseCliArgs(argv: string[]): SpectorCaptureOptions {
  const opts: SpectorCaptureOptions = {
    url: null,
    out: 'tests/output/spector-capture.json',
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--url') opts.url = argv[++i] ?? null;
    else if (arg === '--out') opts.out = argv[++i] ?? opts.out;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
  }

  return opts;
}

export interface SpectorDiagnosticSummary {
  timestamp: string;
  url: string;
  captured: boolean;
  drawCalls: number;
  commandsCount: number;
  uniqueCommands: Record<string, number>;
  fps?: number;
  triangles?: number;
  outputFile: string;
}

export async function runSpectorCapture(
  url: string,
  outputPath: string,
): Promise<SpectorDiagnosticSummary> {
  const outResolved = resolve(outputPath);
  mkdirSync(dirname(outResolved), { recursive: true });

  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'],
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Wait for __bell.ready
    await page.waitForFunction(() => Boolean(window.__bell?.ready), { timeout: 30000 });
    await page.evaluate(() => window.__bell?.ready);

    // Evaluate capture via window.__bell or canvas inspector
    const result = await page.evaluate(async () => {
      const b = window.__bell;
      const stats = b?.stats();

      // If spector is attached to __bell.spector
      const spector = (b as unknown as { spector?: { capture: () => Promise<unknown> } })?.spector;
      let captureData: unknown = null;
      let captureError: string | null = null;
      if (spector && typeof spector.capture === 'function') {
        try {
          captureData = await spector.capture();
        } catch (error) {
          captureError = error instanceof Error ? error.message : String(error);
        }
      }

      return {
        stats,
        captureData,
        captureError,
      };
    });

    if (!result.captureData) {
      throw new Error(result.captureError ?? 'Spector.js capture API is unavailable on this page.');
    }
    const commands = (result.captureData as { commands?: { name?: string }[] }).commands ?? [];
    const uniqueCommands: Record<string, number> = {};
    for (const command of commands) {
      if (command.name) uniqueCommands[command.name] = (uniqueCommands[command.name] ?? 0) + 1;
    }

    const summary: SpectorDiagnosticSummary = {
      timestamp: new Date().toISOString(),
      url,
      captured: true,
      drawCalls: result.stats?.drawCalls ?? 0,
      commandsCount: commands.length,
      uniqueCommands,
      fps: result.stats?.fps,
      triangles: result.stats?.triangles,
      outputFile: outResolved,
    };

    const payload = {
      summary,
      stats: result.stats,
      capture: result.captureData,
    };

    writeFileSync(outResolved, JSON.stringify(payload, null, 2));
    return summary;
  } finally {
    await browser.close();
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const opts = parseCliArgs(args);

  if (opts.help) {
    console.log(`Spector.js Opt-in WebGL Diagnostic Tool:
  bun tools/spector-capture.ts [--url <url>] [--out <output.json>] [--json]

Options:
  --url <url>   Web client URL (must include ?spector=1)
  --out <path>  Output path for diagnostic JSON report (default: tests/output/spector-capture.json)
  --json        Output result in machine-readable JSON format
  --help, -h    Show this help text
`);
    process.exit(0);
  }

  const targetUrl = opts.url ?? 'http://localhost:41060/drive?spector=1';

  try {
    const summary = await runSpectorCapture(targetUrl, opts.out);
    if (opts.json) {
      console.log(JSON.stringify(summary, null, 2));
    } else {
      console.log(`=== Spector.js WebGL Diagnostic Capture ===`);
      console.log(`URL: ${summary.url}`);
      console.log(`Draw Calls: ${summary.drawCalls}`);
      console.log(`Report written to: ${summary.outputFile}`);
    }
  } catch (err) {
    console.error(`Spector capture failed:`, err);
    process.exit(1);
  }
}

if (import.meta.main) {
  void main();
}
