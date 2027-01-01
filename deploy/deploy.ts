// `bun run deploy`: builds the game with the pinned map and ships it to https://city.lyshenko.com.
//   --dry-run      build, check the release and print the remote steps; nothing leaves this machine
//   --build-only   build and check the release in app/dist and stop: deploy/fly takes it from there
//   --rollback     switch the site back to the previous release
//   --host NAME    ssh alias of the VPS (default kartka)
//   --skip-checks  skip `bun run check`
//   --skip-build   with --dry-run: use the existing app/dist
//   --ci           log in as the upload-only user: no sudo, the Caddy site is compared, not installed
// On the VPS: /srv/city/releases/<version> and the symlink /srv/city/current. Unchanged files are hard
// links to the previous release, so a release costs only what changed.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve4, resolve6 } from 'node:dns/promises';
import { join, resolve } from 'node:path';

const SITE = 'city.lyshenko.com';
const VPS_IPV4 = '169.58.239.244';
const VPS_IPV6 = '2a02:c207:2366:7148::1';
const REMOTE = '/srv/city';
const CADDY_SITE = `/etc/caddy/sites/${SITE}.caddy`;
const KEEP_RELEASES = 5;

const ROOT = resolve(import.meta.dir, '..');
const DIST = join(ROOT, 'app/dist');
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const dryRun = flag('--dry-run');
// The upload-only user owns the releases, so a release made by hand must belong to it too.
const DEPLOY_USER = 'citydeploy';
const ci = flag('--ci');
const SUDO = ci ? '' : 'sudo -n ';
const host = args.includes('--host') ? args[args.indexOf('--host') + 1]! : 'kartka';

function fail(message: string): never {
  console.error(`\ndeploy: ${message}`);
  process.exit(1);
}

function run(cmd: string[], cwd = ROOT): void {
  const r = Bun.spawnSync(cmd, { cwd, stdio: ['inherit', 'inherit', 'inherit'] });
  if (r.exitCode !== 0) fail(`failed (${r.exitCode}): ${cmd.join(' ')}`);
}

function output(cmd: string[]): string {
  const r = Bun.spawnSync(cmd, { cwd: ROOT, stderr: 'inherit' });
  if (r.exitCode !== 0) fail(`failed (${r.exitCode}): ${cmd.join(' ')}`);
  return r.stdout.toString().trim();
}

/** Runs a script on the VPS; with --dry-run only prints it. */
function remote(what: string, script: string): void {
  console.log(`\n▸ ${what}`);
  if (dryRun) console.log(script.trim().replace(/^/gm, '    '));
  else run(['ssh', '-o', 'BatchMode=yes', host, `set -eu\n${script}`]);
}

async function dnsProblem(): Promise<string | null> {
  const v4 = await resolve4(SITE).catch(() => []);
  const v6 = await resolve6(SITE).catch(() => []);
  if (v4.length === 1 && v4[0] === VPS_IPV4 && v6.every(ip => ip === VPS_IPV6)) return null;
  return `${SITE} resolves to [${[...v4, ...v6].join(', ')}], the certificate needs A ${VPS_IPV4} (AAAA: none or ${VPS_IPV6})`;
}

function build(): string {
  const commit = output(['git', 'rev-parse', 'HEAD']);
  const dirty = output(['git', 'status', '--porcelain']) !== '';
  if (dirty && !dryRun) fail('uncommitted changes: a release is built from a commit');
  const map = output(['bun', 'scripts/map.ts', 'status']);
  console.log(map);
  if (/missing|differs/.test(map)) fail('the local map is not the pinned one: map:pull or map:publish');
  run(['bun', 'run', 'map:quality']);
  if (!flag('--skip-checks')) run(['bun', 'run', 'check']);
  if (!(dryRun && flag('--skip-build'))) run(['bun', 'run', 'build']);

  const version = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const lock = JSON.parse(readFileSync(join(ROOT, 'map.lock.json'), 'utf8')) as Record<string, { release: string }>;
  const release = {
    version,
    commit,
    dirty,
    world: readFileSync(join(DIST, 'okhtyrka/world.version'), 'utf8').trim(),
    map: Object.fromEntries(Object.entries(lock).map(([name, entry]) => [name, entry.release])),
  };
  writeFileSync(join(DIST, 'release.json'), `${JSON.stringify(release, null, 2)}\n`);
  return version;
}

function checkDist(): void {
  for (const file of ['index.html', 'index.html.br', 'index.html.gz', 'okhtyrka/world.json', 'okhtyrka/chunks.json', 'assets/okh-nb3/catalog.json'])
    if (!existsSync(join(DIST, file))) fail(`app/dist/${file} is missing`);
  let files = 0;
  let bytes = 0;
  for (const entry of readdirSync(DIST, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.endsWith('.map')) continue;
    files++;
    bytes += statSync(join(entry.parentPath, entry.name)).size;
  }
  console.log(`\nrelease: ${files} files, ${(bytes / 1e6).toFixed(0)} MB (source maps stay here)`);
}

const switchTo = (target: string) => `
${SUDO}ln -sfn ${target} ${REMOTE}/current.new
${SUDO}mv -T ${REMOTE}/current.new ${REMOTE}/current
readlink ${REMOTE}/current`;

async function verify(version: string): Promise<void> {
  const get = (path: string) => fetch(`https://${SITE}${path}`, { signal: AbortSignal.timeout(20_000) });
  // The first deploy waits here for the HTTPS certificate.
  let live: { version?: string } = {};
  for (let attempt = 0; attempt < 12 && live.version !== version; attempt++) {
    if (attempt) await Bun.sleep(5000);
    live = await get('/release.json')
      .then(response => response.json() as Promise<{ version: string }>)
      .catch(() => ({}));
  }
  if (live.version !== version) fail(`the site serves ${live.version ?? 'nothing'}, expected ${version}`);
  for (const path of ['/', '/drive', '/fly', '/build', '/okhtyrka/world.version', '/okhtyrka/world.json']) {
    const response = await get(path);
    if (!response.ok) fail(`${path} answers ${response.status}`);
  }
  console.log(`\nhttps://${SITE}/ serves ${version}. Undo: bun run deploy --rollback`);
}

if (flag('--help')) {
  console.log(readFileSync(import.meta.path, 'utf8').split('\n').slice(0, 10).join('\n').replace(/^\/\/ ?/gm, ''));
} else if (flag('--rollback')) {
  remote(
    'switch to the previous release',
    `
now=$(basename "$(readlink ${REMOTE}/current)")
previous=$(ls ${REMOTE}/releases | grep -E '^[0-9]{14}$' | sort | awk -v now="$now" '$0 < now' | tail -n 1)
test -n "$previous" || { echo 'no older release'; exit 1; }
${switchTo('"releases/$previous"')}`,
  );
} else {
  const buildOnly = flag('--build-only');
  const dns = buildOnly ? null : await dnsProblem();
  if (dns && !dryRun) fail(dns);
  const version = build();
  checkDist();
  if (buildOnly) process.exit(0);
  const target = `${REMOTE}/releases/${version}`;

  remote('prepare', `${SUDO}install -d ${ci ? '' : `-o ${DEPLOY_USER} -g ${DEPLOY_USER} `}${REMOTE}/releases ${target}.new`);
  // An upload that was cut off leaves <version>.new. Its finished files are linked like those of the live
  // release, so the next deploy sends only the rest; rsync still compares their content.
  const unfinished = dryRun
    ? []
    : output(['ssh', '-o', 'BatchMode=yes', host, `ls ${REMOTE}/releases | grep -E '^[0-9]{14}\\.new$' | grep -vx '${version}.new' | sort | tail -n 10 || true`])
        .split('\n')
        .filter(Boolean);
  if (unfinished.length) console.log(`continues ${unfinished.join(', ')}`);
  const rsync = [
    // No times: a fresh build in CI has new ones, and unchanged files must still hard-link.
    'rsync', '-ac', '--no-times', '--delete', '--info=stats1,progress2', '--exclude=*.map', '--exclude=*.map.br', '--exclude=*.map.gz',
    '--chmod=D755,F644', ...(ci ? [] : [`--chown=${DEPLOY_USER}:${DEPLOY_USER}`, '--rsync-path=sudo -n rsync']), `--link-dest=${REMOTE}/current/`,
    ...unfinished.map(name => `--link-dest=${REMOTE}/releases/${name}/`),
    '-e', 'ssh -o BatchMode=yes', `${DIST}/`, `${host}:${target}.new/`,
  ];
  console.log('\n▸ upload');
  if (dryRun) console.log(`    ${rsync.join(' ')}`);
  else run(rsync);

  remote('switch', `${SUDO}mv -T ${target}.new ${target}\n${switchTo(`releases/${version}`)}`);

  // The site file changes rarely; a broken one is put back before Caddy ever reloads it.
  const caddy = readFileSync(join(import.meta.dir, 'city.caddy')).toString('base64');
  if (ci)
    remote(
      'site config',
      `echo ${caddy} | base64 -d | cmp -s - ${CADDY_SITE} || echo '::warning::deploy/city.caddy differs from the server: run bun run deploy by hand'`,
    );
  else
    remote(
      'site config',
      `
new=$(mktemp); echo ${dryRun ? '<deploy/city.caddy in base64>' : caddy} | base64 -d > "$new"
if sudo -n cmp -s "$new" ${CADDY_SITE}; then echo unchanged; rm "$new"; exit 0; fi
old=$(mktemp); had=0
if sudo -n test -e ${CADDY_SITE}; then sudo -n cat ${CADDY_SITE} > "$old"; had=1; fi
sudo -n install -m 644 "$new" ${CADDY_SITE}
if ! sudo -n caddy-site check; then
  if [ $had = 1 ]; then sudo -n install -m 644 "$old" ${CADDY_SITE}; else sudo -n rm ${CADDY_SITE}; fi
  echo 'Caddy refused the site file; the old state is back'; exit 1
fi
sudo -n systemctl reload caddy`,
  );
  remote(
    `keep ${KEEP_RELEASES} releases`,
    `
now=$(basename "$(readlink ${REMOTE}/current)")
ls ${REMOTE}/releases | grep -E '^[0-9]{14}(\\.new)?$' | sort | head -n -${KEEP_RELEASES} | grep -vx "$now" |
  while read -r old; do ${SUDO}rm -rf "${REMOTE}/releases/$old"; done || true`,
  );
  if (dryRun) {
    if (dns) console.log(`\nwarning: ${dns}`);
    console.log(`\ndry run: nothing was uploaded. The release is in ${DIST}`);
  } else await verify(version);
}
