// City map packages live outside git, in GitHub Releases. map.lock.json pins the version.
//   bun scripts/map.ts pull      download and unpack whatever differs from map.lock.json
//   bun scripts/map.ts publish [names]   upload changed parts of Okhtyrka or named packages (poltava, sumy, kamianets)
//   bun scripts/map.ts status    say whether the local map matches map.lock.json
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { download, directoryHash, REPO, ROOT, run, sha } from './releases';
import { surveyPackages } from '../app/src/app/survey-catalog';

const LOCK = join(ROOT, 'map.lock.json');
const CACHE = join(ROOT, '.cache/map');
// Separate parts: tiles change often, the NB3 art library rarely, so each is uploaded on its own.
const PARTS: Record<string, string> = {
  tiles: 'app/public/okhtyrka',
  art: 'app/public/assets/okh-nb3',
  kamianets: 'app/public/kamianets',
  ...Object.fromEntries(Object.keys(surveyPackages).map(name => [name, `app/public/${name}`])),
};

// Parts of Okhtyrka; every other package is a place of its own and names its archive itself.
const OKHTYRKA = ['tiles', 'art'];

type Lock = Record<string, { release: string; archive: string; sha256: string; content: string }>;
const SURVEY_RULES = ['land', 'roads', 'buildings', 'vegetation', 'fields', 'street', 'railways'];

function requireSurveyArtwork(name: string, directory: string): void {
  try {
    const raw = readFileSync(join(directory, 'index.json'));
    const { tiles } = JSON.parse(raw.toString()) as { tiles: string[] };
    const art = JSON.parse(readFileSync(join(directory, 'art', 'index.json'), 'utf8'));
    const base = createHash('sha256').update(raw);
    for (const key of tiles) {
      if (!/^-?\d+_-?\d+$/.test(key)) throw new Error('invalid survey tile');
      base.update(Buffer.from(sha(readFileSync(join(directory, `${key}.bin`))), 'hex'));
    }
    if (
      art.version === 1 &&
      art.base === base.digest('hex') &&
      SURVEY_RULES.every(rule => art.rules?.[rule] && typeof art.rules[rule] === 'object')
    )
      return;
  } catch {
    // A partial or legacy package needs the same visual pass as a new survey.
  }
  throw new Error(`Survey artwork is missing or stale. Run bun run map:build ${name} before publishing.`);
}

/** Windows writes `\` where the rest of the world writes `/`, and the pinned hashes hold `/`. */
const portable = (path: string): string => path.replaceAll('\\', '/');

/** One hash over every path and file body: independent of timestamps and tar metadata. */
function contentHash(dir: string): string | null {
  if (!existsSync(dir)) return null;
  return directoryHash(dir);
}

/** Every version that was ever pinned. A local map that equals one of them is old, not somebody's work. */
function everPinned(): Set<string> {
  if (!Bun.which('git')) return new Set();
  const log = Bun.spawnSync(['git', 'log', '-p', '--format=', '--', 'map.lock.json'], { cwd: ROOT });
  return new Set([...log.stdout.toString().matchAll(/"content": "(\w+)"/g)].map(match => match[1]!));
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
    // (used by `bun run dev`) skips the changed part but still downloads missing and outdated ones.
    if (current !== null && !process.argv.includes('--force') && !everPinned().has(current)) {
      if (process.argv.includes('--keep-local')) {
        console.log(`map: keeping local ${name} (differs from map.lock.json)`);
        continue;
      }
      throw new Error(
        `${PARTS[name]} differs from map.lock.json (local changes?). Publish it, or: bun run map:pull --force`,
      );
    }
    const archive = await download(CACHE, entry);
    // Not in app/public: a running `vite` watches it, and Windows then refuses to move the folder.
    const staging = join(CACHE, `${name}.new`);
    rmSync(staging, { recursive: true, force: true });
    mkdirSync(staging, { recursive: true });
    // Relative: GNU tar takes the `C:` of a Windows path for the name of another computer.
    run(['tar', '-xf', portable(relative(ROOT, archive)), '-C', portable(relative(ROOT, staging))]);
    if (contentHash(staging) !== entry.content) throw new Error(`${name}: unpacked content differs`);
    rmSync(dir, { recursive: true, force: true });
    renameSync(staging, dir);
    console.log(`map: ${name} updated`);
  }
}

function publish(names: string[]): void {
  const selected = names.length ? [...new Set(names)] : OKHTYRKA;
  for (const name of selected) {
    if (!Object.hasOwn(PARTS, name)) throw new Error(`unknown map package: ${name}`);
  }
  const lock = readLock();
  mkdirSync(CACHE, { recursive: true });
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const release = `map-${stamp}`;
  const changed: string[] = [];
  for (const name of selected) {
    const path = PARTS[name]!;
    const dir = join(ROOT, path);
    const content = contentHash(dir);
    if (content === null) throw new Error(`${path} is missing`);
    if (lock[name]?.content === content) continue;
    if (Object.hasOwn(surveyPackages, name)) requireSurveyArtwork(name, dir);
    const prefix = OKHTYRKA.includes(name) ? `okhtyrka-${name}` : name;
    const archive = `${prefix}-${content.slice(0, 12)}.tar`;
    run(['tar', '--sort=name', '--mtime=@0', '--owner=0', '--group=0', '--numeric-owner', '-cf', portable(relative(ROOT, join(CACHE, archive))), '-C', portable(relative(ROOT, dir)), '.']);
    lock[name] = { release, archive, sha256: sha(readFileSync(join(CACHE, archive))), content };
    changed.push(join(CACHE, archive));
  }
  if (!changed.length) return console.log('map: nothing changed');
  // Validate the exact combination that the new lock will install. Never let an
  // unpublished neighbour hide a broken seam when publishing just one package.
  for (const [name, path] of Object.entries(PARTS)) {
    // A package that was never published has no version to agree with.
    if (name !== 'art' && lock[name] && contentHash(join(ROOT, path)) !== lock[name].content)
      throw new Error(`${path} differs from the proposed lock; include ${name} in map:publish`);
  }
  run(['bun', 'run', 'map:quality']);
  const surveyOnly = selected.every(name => Object.hasOwn(surveyPackages, name));
  const notes = surveyOnly ? 'Survey map packages.' : 'City map packages.';
  const releaseOptions = !selected.some(name => OKHTYRKA.includes(name)) ? ['--latest=false'] : [];
  run([
    'gh', 'release', 'create', release, '-R', REPO, '--title', release, '--notes', notes,
    ...releaseOptions, ...changed,
  ]);
  writeFileSync(LOCK, `${JSON.stringify(lock, null, 2)}\n`);
  console.log(`map: published ${release}; commit map.lock.json`);
}

function status(): void {
  const lock = readLock();
  for (const [name, path] of Object.entries(PARTS)) {
    const current = contentHash(join(ROOT, path));
    // Not a word that stops a deploy: the game without this package is still whole.
    const state = current === null && !lock[name] ? 'not published yet' : current === null ? 'missing' : current === lock[name]?.content ? 'ok' : 'differs from map.lock.json';
    console.log(`map: ${name} ${state}`);
  }
}

const command = process.argv[2];
if (command === 'pull') await pull();
else if (command === 'publish') publish(process.argv.slice(3));
else if (command === 'status') status();
else {
  console.error('usage: bun scripts/map.ts pull|publish|status');
  process.exit(2);
}
