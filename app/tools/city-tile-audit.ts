import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { createHash } from 'node:crypto';

import { cityTilePacket, UnsupportedCityTileError } from './city-tile-packet';
import { isCompleteGlb } from '../src/render/tile-decode';
import { MAX_PACKET_BYTES } from '../src/render/tile-binary';

interface Row {
  path: string | null;
  status: 'invalid' | 'compatible' | 'unsupported';
  reason?: string;
  fallback?: 'glb';
  inputBytes?: number;
  inputSha256?: string;
  bct1Bytes?: number;
  bct1Sha256?: string;
}
export async function auditCityTiles(manifest: string, reverse = false) {
  const hash = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');
  const refs = new Map<string, { bytes?: number; error?: string }>();
  const files: Row[] = [];
  function add(ref: { glb?: unknown; bytes?: unknown } | null) {
    const path = ref?.glb;
    if (
      typeof path !== 'string' ||
      !/\.glb$/i.test(path) ||
      /[\\:%?#\x00-\x1f]/.test(path) ||
      path.split('/').some(part => !part || part === '.' || part === '..')
    ) {
      files.push({ path: null, status: 'invalid', reason: 'unsafe-reference' });
      return;
    }
    const entry = refs.get(path) ?? {};
    refs.set(path, entry);
    if (ref?.bytes != null) {
      if (
        typeof ref.bytes !== 'number' ||
        !Number.isSafeInteger(ref.bytes) ||
        ref.bytes < 0 ||
        (entry.bytes !== undefined && entry.bytes !== ref.bytes)
      )
        entry.error = 'invalid-or-conflicting-size';
      else entry.bytes = ref.bytes;
    }
  }

  try {
    const chunks = JSON.parse(readFileSync(manifest, 'utf8')).chunks;
    if (!Array.isArray(chunks) || !chunks.length) throw Error();
    for (const chunk of chunks) {
      add(chunk);
      if (chunk?.far != null) add(chunk.far);
    }
  } catch {
    files.push({ path: null, status: 'invalid', reason: 'invalid-manifest' });
  }
  if (refs.size) {
    const root = realpathSync(dirname(manifest));
    const paths = [...refs.keys()];
    if (reverse) paths.reverse();
    for (const path of paths) {
      const entry = refs.get(path)!;
      const row: Row = { path, status: 'invalid' };
      files.push(row);
      let reason = 'unsafe-or-unreadable';
      try {
        const file = realpathSync(resolve(root, path));
        const local = relative(root, file);
        if (isAbsolute(local) || local.split(sep)[0] === '..' || !/\.glb$/i.test(file))
          throw Error();
        const stat = statSync(file);
        if (!stat.isFile()) throw Error();
        if (stat.size > MAX_PACKET_BYTES) {
          row.reason = 'too-large';
          continue;
        }
        const input = await Bun.file(file).arrayBuffer();
        row.inputBytes = input.byteLength;
        row.inputSha256 = hash(new Uint8Array(input));
        reason = entry.error ?? 'size-mismatch';
        if (entry.error || (entry.bytes !== undefined && entry.bytes !== input.byteLength))
          throw Error();
        reason = 'invalid-glb';
        if (!isCompleteGlb(input)) throw Error();
        const json = new Uint8Array(input, 20, new DataView(input).getUint32(12, true));
        if (
          JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(json))?.asset?.version !==
          '2.0'
        )
          throw Error();
        reason = 'conversion-failed';
        const packet = await cityTilePacket(input);
        row.bct1Bytes = packet.byteLength;
        row.bct1Sha256 = hash(new Uint8Array(packet));
        row.status = 'compatible';
      } catch (e) {
        if (e instanceof UnsupportedCityTileError) {
          row.status = 'unsupported';
          row.fallback = 'glb';
        } else row.reason = reason;
      }
    }
  }
  files.sort((a, b) => Buffer.compare(Buffer.from(a.path ?? ''), Buffer.from(b.path ?? '')));
  const counts = { compatible: 0, unsupported: 0, invalid: 0 };
  for (const row of files) counts[row.status]++;
  const corpus = (key: 'input' | 'bct1') =>
    hash(
      JSON.stringify(
        files
          .filter(row => row[`${key}Sha256`])
          .map(row => [row.path, row[`${key}Bytes`], row[`${key}Sha256`]]),
      ),
    );
  return { counts, inputSha256: corpus('input'), bct1Sha256: corpus('bct1'), files };
}

if (import.meta.main) {
  const [manifest, flag, ...extra] = Bun.argv.slice(2);
  if (
    !manifest ||
    manifest.startsWith('--') ||
    (flag !== undefined && flag !== '--reverse') ||
    extra.length
  ) {
    console.error('Usage: bun tools/city-tile-audit.ts PATH_TO_CHUNKS_JSON [--reverse]');
    process.exit(2);
  }
  const report = await auditCityTiles(manifest, flag === '--reverse');
  console.log(JSON.stringify(report, null, 2));
  if (report.counts.invalid) process.exitCode = 1;
}
