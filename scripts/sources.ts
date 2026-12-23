// Sources of the generated art (map/art-sources.md). Nobody needs them to play, develop or build
// the map: only to change the NB3 art library or to cut the photo wall tiles again.
//   bun scripts/sources.ts pull [gemini|nb3-library|nb3-originals|nb3-models]   download into .sources/
//   bun scripts/sources.ts publish    upload changed archives, rewrite sources.lock.json
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { download, files, fileSha, pack, REPO, ROOT, run } from './releases';

const LOCK = join(ROOT, 'sources.lock.json');
const DIR = join(ROOT, '.sources');
const CACHE = join(ROOT, '.cache/sources');
const NB3 = join(DIR, 'nb3');

type Lock = Record<string, { release: string; archive: string; sha256: string; bytes: number }>;
const readLock = (): Lock => (existsSync(LOCK) ? JSON.parse(readFileSync(LOCK, 'utf8')) : {});

/** Members of each archive, relative to .sources. */
function parts(): Record<string, string[]> {
  const list = join(CACHE, 'nb3-library.txt');
  // The packer itself says what it reads, so nothing else gets into the library archive.
  run(['uv', 'run', '-q', '--no-project', '--python', '3.12', '--with-requirements', 'map/requirements.txt',
    'python', '-B', 'map/generator/nb3_pack.py', '--source', NB3, '--out', join(CACHE, 'okh-nb3'), '--list', list]);
  const library = readFileSync(list, 'utf8').trim().split('\n');
  const keys = JSON.parse(readFileSync(join(NB3, 'production/uses.json'), 'utf8')) as Record<string, { output: string }>;
  const originals = [
    ...Object.values(keys).map(use => `production/output/${use.output}`),
    ...['city.jsonl', 'uses.json', 'verify.py', 'materials/library.py', 'cutouts/main.py',
      'detile/repair.py', 'detile/grain.py', 'replay/check.py', 'replay/transforms.py',
      'replay/recipe.json'].map(name => `production/${name}`),
    'codecs/package.py',
  ];
  return {
    gemini: files(join(DIR, 'gemini')).map(file => relative(DIR, file)),
    'nb3-library': library.map(name => `nb3/${name}`),
    'nb3-originals': originals.map(name => `nb3/${name}`),
    'nb3-models': files(join(NB3, 'models')).map(file => relative(DIR, file)).sort(),
  };
}

async function pull(names: string[]): Promise<void> {
  const lock = readLock();
  for (const name of names.length ? names : Object.keys(lock)) {
    const entry = lock[name];
    if (!entry) throw new Error(`unknown archive ${name}; have ${Object.keys(lock).join(', ')}`);
    console.log(`sources: ${name}, ${Math.round(entry.bytes / 1e6)} MB`);
    const archive = await download(CACHE, entry);
    // Local edits survive a second pull unless --force is given.
    const keep = process.argv.includes('--force') ? [] : ['--skip-old-files'];
    run(['tar', '-xf', archive, ...keep, '-C', DIR]);
    rmSync(archive);
  }
  console.log('sources: ready in .sources/');
}

async function publish(): Promise<void> {
  const lock = readLock();
  const release = `sources-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}`;
  const changed: string[] = [];
  for (const [name, members] of Object.entries(parts())) {
    const temporary = join(CACHE, `${name}.tar`);
    pack(temporary, DIR, members);
    const sha256 = await fileSha(temporary);
    if (lock[name]?.sha256 === sha256) {
      rmSync(temporary);
      continue;
    }
    const archive = `okhtyrka-${name}-${sha256.slice(0, 12)}.tar`;
    run(['mv', temporary, join(CACHE, archive)]);
    lock[name] = { release, archive, sha256, bytes: Bun.file(join(CACHE, archive)).size };
    changed.push(join(CACHE, archive));
  }
  if (!changed.length) return console.log('sources: nothing changed');
  if (process.argv.includes('--dry-run')) return console.log(JSON.stringify(lock, null, 2));
  // Not "latest": the map release keeps that mark.
  run(['gh', 'release', 'create', release, '-R', REPO, '--latest=false', '--title', release,
    '--notes', 'Sources of the generated art. See map/art-sources.md and THIRD_PARTY.md.', ...changed]);
  writeFileSync(LOCK, `${JSON.stringify(lock, null, 2)}\n`);
  console.log(`sources: published ${release}; commit sources.lock.json`);
}

const [command, ...rest] = process.argv.slice(2);
mkdirSync(DIR, { recursive: true });
mkdirSync(CACHE, { recursive: true });
if (command === 'pull') await pull(rest.filter(arg => !arg.startsWith('--')));
else if (command === 'publish') await publish();
else {
  console.error('usage: bun scripts/sources.ts pull|publish');
  process.exit(2);
}
