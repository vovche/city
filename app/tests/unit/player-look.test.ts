// The look of the player: saved looks of every age, presets, and parts that are really in the files.
import { describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { parseCrowd } from '../../src/render/avatars/crowd-data';
import { PALETTE_SLOTS, VERTEX_WORDS } from '../../src/render/avatars/crowd-format';
import { VERTEX_BITS } from '../../src/render/avatars/crowd-material';
import {
  DEFAULT_LOOK,
  loadLook,
  LOOK_PRESETS,
  normalizeLook,
  randomLook,
  saveLook,
  type PlayerLook,
} from '../../src/render/avatars/player-look';
import { outfitOf } from '../../src/render/avatars/player-outfit';
import {
  BACKS,
  GLASSES,
  PLAYER_BODIES,
  PLAYER_BODY_KEYS,
} from '../../src/render/avatars/player-wardrobe';

const MAX_FILE_BYTES = 500_000;

describe('saved looks', () => {
  test('nothing and nonsense become the usual look', () => {
    for (const junk of [null, undefined, 7, 'x', [], {}, { body: 'giant', shirt: 'red' }])
      expect(normalizeLook(junk)).toEqual(DEFAULT_LOOK);
  });
  test('looks of older versions keep their colours and hair', () => {
    const look = normalizeLook({ shirt: 3, pants: 2, skin: 4, hair: 2 });
    expect(look).toMatchObject({ body: 'youth', shirt: 3, pants: 2, skin: 4, hair: 'long' });
    expect(normalizeLook({ shirt: 0, pants: 0, skin: 0, hair: 3 }).hat).toBe('cap');
  });
  test('numbers are brought into range and clothes to what the body can wear', () => {
    const look = normalizeLook({ body: 'youth', bottom: 'skirt', shirt: 999, skin: -4 });
    expect(PLAYER_BODIES.youth.bottoms).toContain(look.bottom as 'jeans');
    expect(look.shirt).toBeLessThan(100);
    expect(look.skin).toBe(0);
  });
  test('survive a reload, and a browser that forbids storage', () => {
    const kept = new Map<string, string>();
    const storage = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    };
    const look = LOOK_PRESETS[1]!.look;
    saveLook(look, storage);
    expect(loadLook(storage)).toEqual(look);
    kept.set('bell-appearance', '{broken');
    expect(loadLook(storage)).toEqual(DEFAULT_LOOK);
    const refuse = () => {
      throw new Error('denied');
    };
    expect(() => saveLook(look, { getItem: refuse, setItem: refuse })).not.toThrow();
    expect(loadLook({ getItem: refuse, setItem: refuse })).toEqual(DEFAULT_LOOK);
  });
  test('presets and random looks need no repair', () => {
    expect(new Set(LOOK_PRESETS.map(p => JSON.stringify(p.look))).size).toBe(LOOK_PRESETS.length);
    for (const { look } of LOOK_PRESETS) expect(normalizeLook(look)).toEqual(look);
    for (let i = 0; i < 200; i++) {
      const look = randomLook();
      expect(normalizeLook(look)).toEqual(look);
    }
  });
});

describe.each(PLAYER_BODY_KEYS)('body %s', body => {
  const { tops, bottoms, shoes, hairs, hats, heightM } = PLAYER_BODIES[body];

  test('has every part the editor offers, in a file a phone can load', async () => {
    const path = resolve(import.meta.dir, `../../public/people/player/${body}.bin`);
    const file = await Bun.file(path).bytes();
    expect(file.length).toBeLessThan(MAX_FILE_BYTES);
    const data = await parseCrowd(file, MeshoptDecoder);
    expect(data.vertices.length / VERTEX_WORDS).toBeLessThan(1 << VERTEX_BITS);
    const shape = data.manifest.shapes[0]!;
    expect(shape.heightM).toBeCloseTo(heightM, 2);
    const base = normalizeLook({ ...DEFAULT_LOOK, body });
    const looks: PlayerLook[] = [
      ...tops.map(top => ({ ...base, top })),
      ...bottoms.map(bottom => ({ ...base, bottom })),
      ...shoes.map(item => ({ ...base, shoes: item })),
      ...hairs.flatMap(hair => hats.map(hat => ({ ...base, hair, hat }))),
      ...GLASSES.map(item => ({ ...base, glasses: item })),
      ...BACKS.map(back => ({ ...base, back })),
    ];
    for (const look of looks) {
      const { parts, palette } = outfitOf(look);
      expect(parts.filter(part => !shape.parts[part])).toEqual([]);
      expect(palette).toHaveLength(PALETTE_SLOTS);
      expect(palette.every(c => Number.isInteger(c) && c >= 0 && c <= 0xffffff)).toBe(true);
    }
  });
});
