// The files of public/ that keep their name when their content changes. Browsers keep /assets for
// a year and guess how long to keep /people, so the game asks for them by their content.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const PUBLIC = join(import.meta.dirname, '../public');
const FOLDERS = [
  'towns',
  'people',
  'assets/cars',
  'assets/things',
  'assets/engines',
  'assets/radio',
  'assets/effects',
  'assets/horizon',
  'assets/school-vysoke',
];
const HASH_CHARS = 10;

/** `/people/clips.bin` → the start of the hash of its bytes. */
export function publicHashes(): Record<string, string> {
  const hashes: Record<string, string> = {};
  for (const folder of FOLDERS)
    for (const entry of readdirSync(join(PUBLIC, folder), {
      recursive: true,
      withFileTypes: true,
    })) {
      if (!entry.isFile()) continue;
      const file = join(entry.parentPath, entry.name);
      const url = `/${relative(PUBLIC, file).split(sep).join('/')}`;
      const hash = createHash('sha256').update(readFileSync(file)).digest('hex');
      hashes[url] = hash.slice(0, HASH_CHARS);
    }
  return hashes;
}

/** Stable fingerprints of the bundled model libraries, independent of the game revision. */
export function modelVersions(hashes: Readonly<Record<string, string>>) {
  const group = (prefix: string): string | null => {
    const entries = Object.keys(hashes)
      .filter(url => url.startsWith(prefix))
      .sort();
    if (!entries.length) return null;
    return createHash('sha256')
      .update(JSON.stringify(entries.map(url => [url, hashes[url]])))
      .digest('hex')
      .slice(0, HASH_CHARS);
  };
  return { cars: group('/assets/cars/'), people: group('/people/') };
}
