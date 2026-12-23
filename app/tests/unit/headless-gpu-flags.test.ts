// Headless Chrome with the Vulkan feature (`--use-vulkan` / `--enable-features=Vulkan`) on top of
// `--use-angle=gl` presents a stale canvas: page screenshots show only the city clear colour while
// WebGL renders the full frame (gl.readPixels inside the frame returns the city). Seen as "the city
// disappears in /fly" on 2026-12-19. Every screenshot/bench tool must keep the plain GL flags.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const TOOLS_DIR = join(import.meta.dir, '../../tools');
const VULKAN_FLAG = /--use-vulkan|--enable-features=[^'"`]*Vulkan/;

function toolSources(): { name: string; text: string }[] {
  return readdirSync(TOOLS_DIR, { recursive: true, encoding: 'utf8' })
    .filter(name => name.endsWith('.ts'))
    .map(name => ({ name, text: readFileSync(join(TOOLS_DIR, name), 'utf8') }));
}

describe('headless GPU flags', () => {
  test('the pattern catches the flags that blank screenshots', () => {
    expect(VULKAN_FLAG.test("'--use-vulkan'")).toBe(true);
    expect(VULKAN_FLAG.test("'--enable-features=Vulkan,WebGPU'")).toBe(true);
    expect(VULKAN_FLAG.test("'--enable-gpu', '--use-angle=gl'")).toBe(false);
  });

  test('no browser tool combines Vulkan with headless screenshots', () => {
    const offenders = toolSources()
      .filter(({ text }) => VULKAN_FLAG.test(text))
      .map(({ name }) => name);
    expect(offenders).toEqual([]);
  });
});
