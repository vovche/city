// `bun run dev`: a clean clone to a running city. Installs, fetches the map, starts Vite.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '..');

function run(cmd: string[], cwd: string): void {
  const r = Bun.spawnSync(cmd, { cwd: resolve(ROOT, cwd), stdio: ['inherit', 'inherit', 'inherit'] });
  if (r.exitCode !== 0) process.exit(r.exitCode ?? 1);
}

if (!existsSync(resolve(ROOT, 'app/node_modules')))
  run(['bun', 'install', '--frozen-lockfile'], 'app');
run(['bun', 'scripts/map.ts', 'pull', '--keep-local'], '.');
console.log('\ncity: http://localhost:41060/  (/drive, /fly, /build)\n');
run(['bun', 'run', 'dev'], 'app');
