import { expect, test } from 'bun:test';
import { publicHashes } from '../../tools/public-hashes';

test('every file that changes under its name has a hash of its content', () => {
  const hashes = publicHashes();
  for (const url of [
    '/people/crowd/crowd.bin',
    '/people/crowd/crowd-near.bin',
    '/assets/things/street.json',
    '/assets/horizon/land-town.webp',
    '/assets/school-vysoke/school.glb',
  ])
    expect(hashes[url]).toMatch(/^[0-9a-f]{10}$/);
});
