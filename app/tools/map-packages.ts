// The map packages the build can see in public/. Vite copies that folder into the release, so this is
// what the server will have: a town without its map is not offered (src/app/town-choice.ts).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { surveyPackages } from '../src/app/survey-catalog';
import { TOWNS } from '../src/app/town';

const PUBLIC = join(import.meta.dirname, '../public');

/** `kamianets` has its world.json, `poltava` its index.json. */
export function mapPackages(root = PUBLIC): string[] {
  const has = (path: string) => existsSync(join(root, path));
  return [
    ...TOWNS.filter(town => has(`${town.root}/world.json`)).map(town => town.id),
    ...Object.keys(surveyPackages).filter(name => has(`${name}/index.json`)),
  ];
}
