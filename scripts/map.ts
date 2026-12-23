// Okhtyrka map data lives outside git, in GitHub Releases. map.lock.json pins the version.
//   bun scripts/map.ts pull      download and unpack whatever differs from map.lock.json
//   bun scripts/map.ts publish   pack the local map, upload changed parts, rewrite map.lock.json
//   bun scripts/map.ts status    say whether the local map matches map.lock.json
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '..');
const REPO = 'vovche/city';
const LOCK = join(ROOT, 'map.lock.json');
const CACHE = join(ROOT, '.cache/map');
// Separate parts: tiles change often, the NB3 art library rarely, so each is uploaded on its own.
const PARTS: Record<string, string> = {
  tiles: 'app/public/okhtyrka',
  art: 'app/public/assets/okh-nb3',
};

type Lock = Record<string, { release: string; archive: string; sha256: string; content: string }>;

const sha = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );
}

/** One hash over every path and file body: independent of timestamps and tar metadata. */
function contentHash(dir: string): string | null {
  if (!existsSync(dir)) return null;
  const list = files(dir)
    .map(f => `${relative(dir, f)}\0${sha(readFileSync(f))}`)
    .sort();
  return sha(list.join('\n'));
}

function run(cmd: string[], cwd = ROOT): void {
  const r = Bun.spawnSync(cmd, { cwd, stdout: 'inherit', stderr: 'inherit' });
  if (r.exitCode !== 0) throw new Error(`failed (${r.exitCode}): ${cmd.join(' ')}`);
}

const readLock = (): Lock => (existsSync(LOCK) ? JSON.parse(readFileSync(LOCK, 'utf8')) : {});

async function pull(): Promise<void> {
  const lock = readLock();
  if (!Object.keys(lock).length) throw new Error('map.lock.json is empty: nothing published yet');
  mkdirSync(CACHE, { recursive: true });
  for (const [name, entry] of Object.entries(lock)) {
    const dir = join(ROOT, PARTS[name]!);
    const current = contentHash(dir);
    if (current === entry.content) continue;
    // Never overwrite a map somebody rebuilt locally and has not published yet. `--keep-local`
    // (used by `bun run dev`) skips the changed part but still downloads missing ones.
    if (current !== null && !process.argv.includes('--force')) {
      if (process.argv.includes('--keep-local')) {
        console.log(`map: keeping local ${name} (differs from map.lock.json)`);
        continue;
      }
      throw new Error(
        `${PARTS[name]} differs from map.lock.json (local changes?). Publish it, or: bun run map:pull --force`,
      );
    }
    const archive = join(CACHE, entry.archive);
    if (!existsSync(archive) || sha(readFileSync(archive)) !== entry.sha256) {
      const url = `https://github.com/${REPO}/releases/download/${entry.release}/${entry.archive}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${entry.archive}: HTTP ${response.status} from ${url}`);
      await Bun.write(archive, response);
    }
    if (sha(readFileSync(archive)) !== entry.sha256) throw new Error(`${entry.archive}: bad checksum`);
    const staging = `${dir}.new`;
    rmSync(staging, { recursive: true, force: true });
    mkdirSync(staging, { recursive: true });
    run(['tar', '-xf', archive, '-C', staging]);
    if (contentHash(staging) !== entry.content) throw new Error(`${name}: unpacked content differs`);
    rmSync(dir, { recursive: true, force: true });
    renameSync(staging, dir);
    console.log(`map: ${name} updated`);
  }
}

function publish(): void {
  const lock = readLock();
  mkdirSync(CACHE, { recursive: true });
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const release = `map-${stamp}`;
  const changed: string[] = [];
  for (const [name, path] of Object.entries(PARTS)) {
    const dir = join(ROOT, path);
    const content = contentHash(dir);
    if (content === null) throw new Error(`${path} is missing`);
    if (lock[name]?.content === content) continue;
    const archive = `okhtyrka-${name}-${content.slice(0, 12)}.tar`;
    run(['tar', '--sort=name', '--mtime=@0', '--owner=0', '--group=0', '--numeric-owner', '-cf', join(CACHE, archive), '-C', dir, '.']);
    lock[name] = { release, archive, sha256: sha(readFileSync(join(CACHE, archive))), content };
    changed.push(join(CACHE, archive));
  }
  if (!changed.length) return console.log('map: nothing changed');
  run(['gh', 'release', 'create', release, '-R', REPO, '--title', release, '--notes', 'Okhtyrka map data', ...changed]);
  writeFileSync(LOCK, `${JSON.stringify(lock, null, 2)}\n`);
  console.log(`map: published ${release}; commit map.lock.json`);
}

function status(): void {
  const lock = readLock();
  for (const [name, path] of Object.entries(PARTS)) {
    const current = contentHash(join(ROOT, path));
    const state = current === null ? 'missing' : current === lock[name]?.content ? 'ok' : 'differs from map.lock.json';
    console.log(`map: ${name} ${state}`);
  }
}

const command = process.argv[2];
if (command === 'pull') await pull();
else if (command === 'publish') publish();
else if (command === 'status') status();
else {
  console.error('usage: bun scripts/map.ts pull|publish|status');
  process.exit(2);
}
