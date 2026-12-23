// What the player sees as the version of this build: the v* release tag on the built commit,
// otherwise the short commit hash. `+` marks uncommitted changes.
import { execFileSync } from 'node:child_process';

export function buildLabel(): string {
  const git = (...args: string[]): string =>
    execFileSync('git', args, { cwd: import.meta.dirname, encoding: 'utf8' }).trim();
  try {
    const tag = git('tag', '--points-at', 'HEAD', '--list', 'v*', '--sort=-v:refname').split(
      '\n',
    )[0];
    const label = tag || git('rev-parse', '--short=7', 'HEAD');
    return git('status', '--porcelain') ? `${label}+` : label;
  } catch {
    return 'dev'; // built from an archive without git
  }
}
