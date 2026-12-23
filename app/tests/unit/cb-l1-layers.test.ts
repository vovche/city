import { describe, expect, test } from 'bun:test';
import {
  LAYERS_STORAGE_KEY,
  allLayersOn,
  cameraMaskFor,
  heightfieldLayersFor,
  layerBit,
  loadLayerState,
  parseLayersParam,
  saveLayerState,
} from '../../src/render/layers';
import { MESH_LAYER_IDS } from '../../src/render/layer-families';

describe('CB-L1 parseLayersParam', () => {
  test('minus disables, plain and plus enable', () => {
    const parsed = parseLayersParam('?layers=-buildings,+trees,roads');
    expect(parsed.states).toEqual({ buildings: false, trees: true, roads: true });
    expect(parsed.unknown).toEqual([]);
  });

  test('unknown ids are reported and ignored', () => {
    const parsed = parseLayersParam('layers=-aerial,-ufo,,%2Dcars');
    expect(parsed.states).toEqual({ cars: false });
    expect(parsed.unknown).toEqual(['-aerial', '-ufo']);
  });

  test('no parameter means no states', () => {
    expect(parseLayersParam('?quality=low')).toEqual({ states: {}, unknown: [] });
    expect(parseLayersParam('')).toEqual({ states: {}, unknown: [] });
  });
});

describe('CB-L1 storage', () => {
  test('round trip keeps disabled layers', () => {
    const memory = new Map<string, string>();
    const storage = {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
    };
    const state = { ...allLayersOn(), trees: false, roads: false };
    saveLayerState(storage, state);
    expect(memory.has(LAYERS_STORAGE_KEY)).toBe(true);
    expect(loadLayerState(storage)).toEqual(state);
  });

  test('a throwing or missing storage leaves everything on', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadLayerState(broken)).toEqual(allLayersOn());
    expect(() => saveLayerState(broken, allLayersOn())).not.toThrow();
    expect(loadLayerState(null)).toEqual(allLayersOn());
    expect(loadLayerState({ getItem: () => '{not json' })).toEqual(allLayersOn());
  });
});

describe('CB-L1 shared heightfield', () => {
  test('hiding buildings removes their shadow and all shared AO even with trees visible', () => {
    const state = allLayersOn();
    expect(heightfieldLayersFor(state)).toEqual({ shadow: 1, occlusion: 1 });
    state.buildings = false;
    expect(state.trees).toBe(true);
    expect(heightfieldLayersFor(state)).toEqual({ shadow: 0, occlusion: 0 });
    state.trees = false;
    expect(heightfieldLayersFor(state)).toEqual({ shadow: 0, occlusion: 0 });
    state.buildings = true;
    expect(heightfieldLayersFor(state)).toEqual({ shadow: 1, occlusion: 0.5 });
  });
});

describe('CB-L1 masks', () => {
  test('layer bits are distinct and above the 16 low bits', () => {
    const bits = MESH_LAYER_IDS.map(layerBit);
    expect(new Set(bits).size).toBe(bits.length);
    for (const bit of bits) expect(bit >= 1 << 16 && bit < 0x10000000).toBe(true);
  });

  test('a disabled layer clears only its bit; default meshes stay visible', () => {
    const all = cameraMaskFor(allLayersOn());
    const off = cameraMaskFor({ ...allLayersOn(), buildings: false });
    expect(off & layerBit('buildings')).toBe(0);
    expect(off & layerBit('roads')).not.toBe(0);
    expect(off & 0x0fffffff & 0xffff).toBe(all & 0xffff);
  });
});
