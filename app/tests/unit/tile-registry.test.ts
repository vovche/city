import { describe, expect, test } from 'bun:test';
import { registerLoadedTiles } from '../../src/app/city-ground';
import type { Session } from '../../src/app/session';
import { forgetTile, isTileRegistered, rememberTile } from '../../src/app/tile-registry';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';

function city() {
  const calls: string[] = [];
  const service = (name: string) => ({
    addTile: (id: string) => {
      calls.push(`${name}:${id}`);
      return null;
    },
    applyTile: (id: string) => void calls.push(`${name}:${id}`),
  });
  const chunkMeshes = new Map<string, AbstractMesh[]>([
    ['a', []],
    ['b', []],
  ]);
  const s = {
    world: { chunkMeshes },
    surfaceIndex: service('ground'),
    water: service('water'),
    parkedMask: service('mask'),
    parkedCars: { applyTile: () => 0, refreshBounds() {} },
  } as unknown as Session;
  const register = (): string[] => {
    calls.length = 0;
    registerLoadedTiles(s);
    return [...calls];
  };
  return { s, chunkMeshes, service, register };
}
const tile = (id: string): string[] => [`ground:${id}`, `water:${id}`, `mask:${id}`];

describe('tile registration', () => {
  test('the second call does no work', () => {
    const { register } = city();
    expect(register()).toEqual([...tile('a'), ...tile('b')]);
    expect(register()).toEqual([]);
  });

  test('a tile with new meshes and a new tile are registered, the others are not', () => {
    const { chunkMeshes, register } = city();
    register();
    chunkMeshes.set('a', []);
    chunkMeshes.set('c', []);
    expect(register()).toEqual([...tile('a'), ...tile('c')]);
  });

  test('a replaced service gets every tile again', () => {
    const { s, service, register } = city();
    register();
    for (const key of ['parkedMask', 'water'] as const) {
      Object.assign(s, { [key]: service(key === 'water' ? 'water' : 'mask') });
      expect(register()).toEqual([...tile('a'), ...tile('b')]);
      expect(register()).toEqual([]);
    }
  });

  test('before the parked cars exist the ground is not indexed, so the tile comes again', () => {
    const { s, register } = city();
    const { parkedCars } = s;
    s.parkedCars = null;
    const unfinished = ['water:a', 'mask:a', 'water:b', 'mask:b'];
    expect(register()).toEqual(unfinished);
    expect(register()).toEqual(unfinished);
    s.parkedCars = parkedCars;
    expect(register()).toEqual([...tile('a'), ...tile('b')]);
    expect(register()).toEqual([]);
  });

  test('without water nothing counts as finished', () => {
    const { s, service, register } = city();
    Object.assign(s, { water: null });
    expect(register()).toEqual(['ground:a', 'ground:b']);
    Object.assign(s, { water: service('water') });
    expect(register()).toEqual([...tile('a'), ...tile('b')]);
  });

  test('a streamed tile counts until it is forgotten', () => {
    const { s, chunkMeshes, register } = city();
    const services = { ground: s.surfaceIndex, water: s.water, mask: s.parkedMask };
    const meshes = chunkMeshes.get('a')!;
    rememberTile(meshes, services);
    expect(isTileRegistered(meshes, services)).toBe(true);
    expect(register()).toEqual(tile('b'));
    forgetTile(meshes);
    expect(register()).toEqual(tile('a'));
  });
});
