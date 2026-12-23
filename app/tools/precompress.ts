// Writes `.br` and `.gz` next to every compressible file in dist/, so Caddy's
// `file_server { precompressed br gzip }` serves them with no CPU per request.
// Usage: bun tools/precompress.ts [dir=dist] [--fast]   (--fast: lower Brotli quality for files over 5 MB, for tests)
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const COMPRESSIBLE = /\.(js|css|html|json|glb|svg|wasm|map|txt)$/;
/** Below this the headers cost more than the saving. */
const MIN_BYTES = 512;
const FAST_LIMIT_BYTES = 5_000_000;

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (COMPRESSIBLE.test(entry.name)) yield path;
  }
}

export function precompress(dir: string, fast = false): { files: number; br: number; raw: number } {
  const total = { files: 0, br: 0, raw: 0 };
  for (const file of walk(dir)) {
    const source = readFileSync(file);
    if (source.length < MIN_BYTES) continue;
    const brPath = `${file}.br`;
    const gzPath = `${file}.gz`;
    const fresh = (path: string): boolean => {
      try {
        return statSync(path).mtimeMs >= statSync(file).mtimeMs;
      } catch {
        return false;
      }
    };
    // Deterministic: same input, same bytes (no timestamps in Brotli; gzip mtime is zeroed by node).
    if (!fresh(brPath)) {
      // --fast only weakens the big model (42 s at quality 11); code and JSON stay at release quality
      const quality = fast && source.length > FAST_LIMIT_BYTES ? 4 : constants.BROTLI_MAX_QUALITY;
      writeFileSync(
        brPath,
        brotliCompressSync(source, {
          params: {
            [constants.BROTLI_PARAM_QUALITY]: quality,
            [constants.BROTLI_PARAM_LGWIN]: 24,
            [constants.BROTLI_PARAM_SIZE_HINT]: source.length,
          },
        }),
      );
    }
    if (!fresh(gzPath))
      writeFileSync(
        gzPath,
        gzipSync(source, { level: fast && source.length > FAST_LIMIT_BYTES ? 6 : 9 }),
      );
    total.files++;
    total.raw += source.length;
    total.br += statSync(brPath).size;
  }
  return total;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const dir = resolve(args.find(a => !a.startsWith('--')) ?? 'dist');
  const t = precompress(dir, args.includes('--fast'));
  console.log(
    `precompress: ${t.files} files, ${(t.raw / 1e6).toFixed(1)} MB -> ${(t.br / 1e6).toFixed(1)} MB br`,
  );
}
