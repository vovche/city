import { test, expect, afterEach } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync, truncateSync, symlinkSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { triangle, glbOf, tilePacket } from './tile-binary-fixture';

import { auditCityTiles } from '../../tools/city-tile-audit';
import { MAX_PACKET_BYTES } from '../../src/render/tile-binary';
const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true });
});
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'p4-det-'));
  dirs.push(dir);
  const root = join(dir, 'world');
  mkdirSync(join(root, 'hills'), { recursive: true });
  const { json, bin } = triangle();
  const raw = glbOf(json, bin);
  writeFileSync(join(root, 'z.glb'), new Uint8Array(raw));
  json.nodes![0]!.rotation = [0, 0, 0, 1];
  writeFileSync(join(root, 'hills/Ліс 1.glb'), new Uint8Array(glbOf(json, bin)));
  async function run(chunks: unknown[], reverse = false, code = 0) {
    const manifest = join(root, 'chunks.json');
    writeFileSync(manifest, JSON.stringify({ chunks }));
    const report = await auditCityTiles(manifest, reverse);
    expect(report.counts.invalid ? 1 : 0).toBe(code);
    return JSON.stringify(report);
  }
  return { dir, root, raw, run };
}
test('unique nested near/far, complete hashes, explicit fallback and identical reports', async () => {
  const { raw, run } = fixture();
  const chunks = [
    { glb: 'z.glb', far: { glb: 'hills/Ліс 1.glb' } },
    { glb: 'z.glb', bytes: raw.byteLength },
  ];
  const report = await run(chunks);
  expect(await run(chunks, true)).toBe(report);
  const { counts, files, inputSha256, bct1Sha256 } = JSON.parse(report);
  expect(counts).toEqual({ compatible: 1, unsupported: 1, invalid: 0 });
  expect(inputSha256).not.toBe(bct1Sha256);
  expect(files[0]).toMatchObject({ path: 'hills/Ліс 1.glb', fallback: 'glb' });
  const digest = (b: ArrayBuffer) =>
    new Bun.CryptoHasher('sha256').update(new Uint8Array(b)).digest('hex');
  expect(files[1]).toMatchObject({
    inputBytes: raw.byteLength,
    inputSha256: digest(raw),
    bct1Bytes: tilePacket().byteLength,
    bct1Sha256: digest(tilePacket()),
  });
});
test('unsafe paths, conflicting sizes and malformed containers fail closed', async () => {
  const { dir, root, raw, run } = fixture();
  const outside = join(dir, 'outside.glb');
  writeFileSync(outside, new Uint8Array(raw));
  symlinkSync(outside, join(root, 'link.glb'));
  writeFileSync(join(root, 'bad.glb'), new Uint8Array(raw.slice(0, -4)));
  const chunks: unknown[] = [
    outside,
    '../outside.glb',
    'https://host/a.glb',
    'z.glb?q',
    'link.glb',
    'bad.glb',
  ].map(glb => ({ glb }));
  chunks.push({ glb: 'z.glb', bytes: raw.byteLength }, { glb: 'z.glb', bytes: 1 });
  const report = await run(chunks, false, 1);
  expect(await run(chunks, true, 1)).toBe(report);
  expect(report).not.toContain(dir);
  expect(JSON.parse(report).counts.invalid).toBe(7);
  expect(JSON.parse(await run([{ glb: 'z.glb', bytes: 1 }], false, 1)).counts.invalid).toBe(1);
});

test('empty manifests and oversized inputs fail before hashing', async () => {
  const { root, run } = fixture();
  expect(await run([], false, 1)).toContain('invalid-manifest');
  truncateSync(join(root, 'z.glb'), MAX_PACKET_BYTES + 1);
  expect(JSON.parse(await run([{ glb: 'z.glb' }], false, 1)).files).toEqual([
    { path: 'z.glb', status: 'invalid', reason: 'too-large' },
  ]);
});
