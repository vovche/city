// Data archives in GitHub Releases: hashing, packing, downloading. Used by map.ts and sources.ts.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const ROOT = resolve(import.meta.dir, '..');
export const REPO = 'vovche/city';

export const sha = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');

/** Hash of a file of any size without loading it whole. */
export async function fileSha(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

export function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );
}

export function run(cmd: string[], cwd = ROOT): void {
  const r = Bun.spawnSync(cmd, { cwd, stdout: 'inherit', stderr: 'inherit' });
  if (r.exitCode !== 0) throw new Error(`failed (${r.exitCode}): ${cmd.join(' ')}`);
}

/** The same files always give the same archive: no times, owners or modes of this machine. */
export function pack(archive: string, dir: string, members: string[]): void {
  const list = `${archive}.list`;
  writeFileSync(list, members.join('\0'));
  run(['tar', '--sort=name', '--mtime=@0', '--owner=0', '--group=0', '--numeric-owner', '--mode=a=rX,u+w', '-cf', archive, '-C', dir, '--null', '-T', list]);
  rmSync(list);
}

/** Leaves a verified archive in `cache`; an already verified one is not downloaded again. */
export async function download(
  cache: string,
  entry: { release: string; archive: string; sha256: string },
): Promise<string> {
  const archive = join(cache, entry.archive);
  if (existsSync(archive) && (await fileSha(archive)) === entry.sha256) return archive;
  const url = `https://github.com/${REPO}/releases/download/${entry.release}/${entry.archive}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${entry.archive}: HTTP ${response.status} from ${url}`);
  await Bun.write(`${archive}.part`, response);
  if ((await fileSha(`${archive}.part`)) !== entry.sha256)
    throw new Error(`${entry.archive}: bad checksum`);
  renameSync(`${archive}.part`, archive);
  return archive;
}
