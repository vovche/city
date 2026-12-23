import { describe, expect, test } from 'bun:test';
import {
  applyEdit,
  disc,
  quadCentre,
  quadSize,
  rectQuad,
  segmentDistance,
  stretchQuad,
  strip,
  type Quad,
} from '../../src/build/geometry';
import { FENCES, ROOFS, TREES, WALLS } from '../../src/build/palette';
import { describeSession, isEmptySession } from '../../src/build/review';
import { fromMap, mapFrame, toMap, viewSpanPx, windowAt } from '../../src/build/minimap';
import {
  clamp,
  nextId,
  parseEdits,
  Session,
  serialize,
  unknownIds,
  type EditSession,
} from '../../src/build/session';

const box = (cx: number, cz: number, length: number, width: number): Quad => [
  [cx - length / 2, cz - width / 2],
  [cx + length / 2, cz - width / 2],
  [cx + length / 2, cz + width / 2],
  [cx - length / 2, cz + width / 2],
];

const house = {
  id: 'edit/1',
  x: 700,
  z: 900,
  yaw: 0,
  length: 12,
  width: 9,
  levels: 1,
  wall: 'house_brick_red',
  roof: 'roof_red',
};

const size = (q: Quad): [number, number] => {
  const s = quadSize(q);
  return [s.length, s.width];
};

describe('editor geometry, wave E2', () => {
  test('length/width stretch the outline along its own long and short side, about its centre', () => {
    const q = applyEdit(box(100, 200, 12, 8), { dx: 0, dz: 0, yaw: 0, length: 1.5, width: 0.5 });
    expect(size(q).map(v => v.toFixed(6))).toEqual(['18.000000', '4.000000']);
    expect(quadCentre(q)).toEqual([100, 200]);
  });

  test('a turned outline is stretched along its own axis, not along x', () => {
    const turned = applyEdit(box(100, 200, 12, 8), { dx: 0, dz: 0, yaw: Math.PI / 2 });
    const stretched = applyEdit(box(100, 200, 12, 8), {
      dx: 0,
      dz: 0,
      yaw: Math.PI / 2,
      length: 1.5,
      width: 1,
    });
    const [ax, az] = quadCentre(turned);
    const [bx, bz] = quadCentre(stretched);
    expect([ax, az]).toEqual([bx, bz]);
    // 12 m long side now lies along z: 18 after the stretch.
    const zs = stretched.map(c => c[1]);
    const xs = stretched.map(c => c[0]);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(18, 6);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(8, 6);
  });

  test('stretch of 1 leaves the corners untouched', () => {
    const q = box(3, 4, 10, 6);
    expect(applyEdit(q, { dx: 0, dz: 0, yaw: 0, length: 1, width: 1 })).toEqual(q);
    expect(stretchQuad(q, 1, 1)).toBe(q);
  });

  test('rectQuad makes the size it is asked for, at any turn', () => {
    expect(size(rectQuad(5, -3, 0, 14, 6))).toEqual([14, 6]);
    const tilted = rectQuad(5, -3, 0.7, 14, 6);
    expect(size(tilted).map(v => v.toFixed(6))).toEqual(['14.000000', '6.000000']);
    expect(quadCentre(tilted).map(v => v.toFixed(6))).toEqual(['5.000000', '-3.000000']);
  });

  test('rectQuad and the generator agree on the turn: +90 deg sends the long side north', () => {
    const q = rectQuad(0, 0, Math.PI / 2, 10, 4);
    // Long axis along z, and the first edge still is a long one.
    expect(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1])).toBeCloseTo(10, 9);
  });

  test('segmentDistance and strip', () => {
    expect(segmentDistance([5, 3], [0, 0], [10, 0])).toBeCloseTo(3, 9);
    expect(segmentDistance([-4, 0], [0, 0], [10, 0])).toBeCloseTo(4, 9);
    const quads = strip(
      [
        [0, 0],
        [10, 0],
      ],
      1,
    );
    expect(quads).toHaveLength(1);
    const zs = quads[0]!.map(c => c[1]);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(1, 9);
    expect(strip([[0, 0]], 1)).toEqual([]);
  });

  test('disc has as many corners as asked and keeps its radius', () => {
    const d = disc(2, 3, 4, 6);
    expect(d).toHaveLength(6);
    for (const [x, z] of d) expect(Math.hypot(x - 2, z - 3)).toBeCloseTo(4, 9);
  });
});

describe('editor session, wave E2', () => {
  test('a full session round-trips through the file', () => {
    const text = serialize(
      {
        buildings: [
          {
            id: 'osm/9',
            dx: 1,
            dz: -2,
            yaw: 0.5,
            length: 1.25,
            width: 0.75,
            wall: 'school_blue',
            roof: 'roof_green',
          },
        ],
        added: [
          house,
          { ...house, id: 'edit/2', levels: 3, wall: 'building_apartments', roof: 'roof_flat' },
        ],
        fences: [
          {
            id: 'f/1',
            pts: [
              [1, 2],
              [30, 2],
              [30, 12],
            ],
            type: 'fence_blue',
            height: 1.8,
          },
        ],
        trees: [{ id: 't/1', op: 'add', x: 5, z: 6, kind: 'birch' }],
      },
      'hash',
    );
    const parsed = parseEdits(text)!;
    expect(parsed?.worldHash).toBe('hash');
    const session = parsed.session;
    expect(session.buildings).toEqual([
      {
        id: 'osm/9',
        dx: 1,
        dz: -2,
        yaw: 0.5,
        length: 1.25,
        width: 0.75,
        wall: 'school_blue',
        roof: 'roof_green',
      },
    ]);
    expect(session.added.map(a => [a.id, a.levels, a.wall, a.roof])).toEqual([
      ['edit/1', 1, 'house_brick_red', 'roof_red'],
      ['edit/2', 3, 'building_apartments', 'roof_flat'],
    ]);
    expect(session.fences).toEqual([
      {
        id: 'f/1',
        pts: [
          [1, 2],
          [30, 2],
          [30, 12],
        ],
        type: 'fence_blue',
        height: 1.8,
      },
    ]);
    expect(session.trees).toEqual([{ id: 't/1', op: 'add', x: 5, z: 6, kind: 'birch' }]);
    // The same session gives the same bytes.
    expect(serialize(session, 'hash')).toBe(text);
    const file = JSON.parse(text);
    expect(Object.keys(file.added[0])).toEqual([
      'id',
      'x',
      'z',
      'yaw',
      'length',
      'width',
      'levels',
      'wall',
      'roof',
    ]);
    expect(file.added.map((a: { id: string }) => a.id)).toEqual(['edit/1', 'edit/2']);
  });

  test('undo returns to the state before a change, placed objects included', () => {
    const s = new Session();
    s.beginChange();
    s.upsertAdded(house);
    s.endChange();
    s.beginChange();
    s.upsertTree({ id: s.nextTreeId(), op: 'add', x: 1, z: 2, kind: 'oak' });
    s.endChange();
    expect(s.value.added).toHaveLength(1);
    expect(s.value.trees).toHaveLength(1);
    expect(s.undo()).toBe(true);
    expect(s.value.trees).toHaveLength(0);
    expect(s.value.added).toHaveLength(1);
    expect(s.undo()).toBe(true);
    expect(s.value).toEqual({ buildings: [], added: [], fences: [], trees: [] });
    expect(s.undo()).toBe(false);
  });

  test('a change that changes nothing is not an undo step', () => {
    const s = new Session();
    s.beginChange();
    s.upsertAdded({ ...house });
    s.endChange();
    s.beginChange();
    s.upsertAdded({ ...house });
    s.endChange();
    expect(s.undo()).toBe(true);
    expect(s.value.added).toEqual([]);
    expect(s.undo()).toBe(false);
  });

  test('a base building: size multipliers and colours are kept; neutral values leave the file', () => {
    const s = new Session();
    s.apply('osm/1', { length: 1, width: 1, wall: 'neon_pink' });
    expect(s.value.buildings).toEqual([]);
    s.apply('osm/1', { length: 9, width: 0.1, roof: 'roof_red' });
    // Clamped to the generator's 0.5..2.
    expect(s.value.buildings[0]).toEqual({ id: 'osm/1', length: 2, width: 0.5, roof: 'roof_red' });
    s.apply('osm/1', { length: 1, width: 1, roof: '' });
    expect(s.value.buildings).toEqual([]);
    s.apply('osm/1', { wall: 'school_turquoise' });
    expect(JSON.parse(serialize(s.value, 'h')).buildings).toEqual([
      { id: 'osm/1', wall: 'school_turquoise' },
    ]);
  });

  test('an unpaintable added building is dropped, the others keep their ids', () => {
    const s = new Session();
    s.upsertAdded(house);
    s.upsertAdded({ ...house, id: 'edit/2', wall: 'neon_pink' });
    expect(s.value.added.map(a => a.id)).toEqual(['edit/1']);
    // A fence needs two points and a known type; the height is clamped.
    s.upsertFence({ id: 'f/1', pts: [[0, 0]], type: 'fence_wood', height: 1.3 });
    expect(s.value.fences).toEqual([]);
    s.upsertFence({
      id: 'f/2',
      pts: [
        [0, 0],
        [1, 1],
      ],
      type: 'fence_wood',
      height: 99,
    });
    expect(s.value.fences).toEqual([
      {
        id: 'f/2',
        pts: [
          [0, 0],
          [1, 1],
        ],
        type: 'fence_wood',
        height: 3,
      },
    ]);
  });

  test('removePlaced deletes only what the session itself added', () => {
    const s = new Session();
    s.upsertAdded(house);
    s.upsertTree({ id: 't/1', op: 'add', x: 1, z: 2, kind: 'oak' });
    s.apply('osm/5', { dx: 1, dz: 0, yaw: 0 });
    expect(s.removePlaced('edit/1')).toBe(true);
    expect(s.removePlaced('t/9')).toBe(false);
    expect(s.removePlaced('osm/5')).toBe(true);
    expect(s.value).toEqual({
      buildings: [],
      added: [],
      fences: [],
      trees: [{ id: 't/1', op: 'add', x: 1, z: 2, kind: 'oak' }],
    });
  });

  test('nextId never renumbers: the lowest free number is used', () => {
    expect(nextId([], 'edit')).toBe('edit/1');
    expect(nextId(['edit/1', 'edit/2'], 'edit')).toBe('edit/3');
    expect(nextId(['edit/2'], 'edit')).toBe('edit/1');
    expect(nextId(['edit/1', 'f/1'], 'f')).toBe('f/2');
  });

  test("unknownIds reports base ids the package lacks, but not the session's own added buildings", () => {
    const session: EditSession = {
      buildings: [
        { id: 'osm/1', dx: 0, dz: 0, yaw: 0 },
        { id: 'edit/7', dx: 1, dz: 0, yaw: 0 },
      ],
      added: [house],
      fences: [],
      trees: [],
    };
    expect(unknownIds(session, new Set(['osm/1']))).toEqual(['edit/7']);
  });

  test('entries the generator would refuse are dropped on read', () => {
    const text = JSON.stringify({
      format: 'bell-okhtyrka.edits',
      version: 1,
      buildings: [
        { id: 'osm/1', dx: 'three' },
        { id: 'osm/2', dx: 1 },
      ],
      added: [{ id: 'edit/1', x: 1, z: 1 }, { ...house }],
      fences: [
        {
          id: 'f/1',
          type: 'fence_lava',
          pts: [
            [0, 0],
            [1, 0],
          ],
        },
      ],
      trees: [{ id: 't/1', op: 'add', x: 1, z: 1, kind: 'palm' }],
    });
    const parsed = parseEdits(text)!;
    expect(parsed.session.buildings.map(b => b.id)).toEqual(['osm/2']);
    expect(parsed.session.added.map(a => a.id)).toEqual(['edit/1']);
    expect(parsed.session.fences).toEqual([]);
    expect(parsed.session.trees).toEqual([]);
    expect(parseEdits('{"format": "other", "version": 1}')).toBeNull();
    expect(parseEdits('not json')).toBeNull();
  });

  test('clamp keeps the generator limits', () => {
    expect(clamp(5, 0.5, 2)).toBe(2);
    expect(clamp(-1, 0.5, 2)).toBe(0.5);
    expect(clamp(1.2, 0.5, 2)).toBe(1.2);
  });
});

describe('editor palette', () => {
  test('names are unique inside a palette and the lists are not empty', () => {
    for (const list of [WALLS, ROOFS, FENCES, TREES]) {
      const names = list.map(s => s.name);
      expect(new Set(names).size).toBe(names.length);
      expect(names.length).toBeGreaterThan(3);
      for (const s of list) expect(s.hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  test('the palettes are the generator lists (build_data.py EDIT_*)', () => {
    expect(WALLS.map(s => s.name)).toEqual([
      'house_brick_red',
      'house_brick_white',
      'school_blue',
      'school_turquoise',
      'building_house',
      'building_residential',
      'building_apartments',
      'building_commercial',
      'building_industrial',
    ]);
    expect(ROOFS.map(s => s.name)).toEqual([
      'roof_slate',
      'roof_slate_dark',
      'roof_red',
      'roof_brown',
      'roof_gray',
      'roof_green',
      'roof_metal',
      'roof_flat',
    ]);
    expect(FENCES.map(s => s.name)).toEqual([
      'fence_wood',
      'fence_metal',
      'fence_mesh',
      'fence_brick',
      'fence_concrete',
      'fence_blue',
      'fence_green',
      'fence_sheet',
    ]);
    expect(TREES.map(s => s.name)).toEqual(['spruce', 'oak', 'poplar', 'birch', 'linden']);
  });
});

describe('editor save review', () => {
  test('describes every change of a session in words, one line each', () => {
    const lines = describeSession(
      {
        buildings: [
          {
            id: 'osm/9',
            dx: 2,
            dz: -1,
            yaw: 0.5235987755982988,
            length: 1.5,
            width: 0.5,
            wall: 'school_blue',
            roof: 'roof_green',
          },
          { id: 'infill/3', remove: true },
        ],
        added: [house],
        fences: [
          {
            id: 'f/1',
            pts: [
              [0, 0],
              [30, 0],
            ],
            type: 'fence_blue',
            height: 1.8,
          },
        ],
        trees: [{ id: 't/1', op: 'add', x: 5, z: 6, kind: 'birch' }],
      },
      id => (id === 'osm/9' ? 'вулиця Шевченка 12' : null),
      id => (id === 'osm/9' ? { length: 10, width: 8 } : null),
    );
    expect(lines).toHaveLength(5);
    expect(lines[0]).toBe(
      'osm/9 · вулиця Шевченка 12 — зсув схід 2 м, північ 1 м; поворот 30° ←; розмір ×1.5 довжини, ×0.5 ширини (15 м × 4 м); стіни: Блакитний; дах: Зелений',
    );
    expect(lines[1]).toBe('infill/3 — видалити');
    expect(lines[2]).toMatch(
      /^edit\/1 · новий будинок 12 м × 9 м, 1 поверх, стіни: Червона цегла, дах: Червоний — \(700, 900\)$/,
    );
    expect(lines[3]).toBe('f/1 · паркан Синій (профлист), 1.8 м, довжина 30 м, точок 2');
    expect(lines[4]).toBe('t/1 · дерево: Береза — (5, 6)');
  });

  test('a building without changes and an empty session give no lines', () => {
    const empty: EditSession = { buildings: [], added: [], fences: [], trees: [] };
    expect(describeSession(empty)).toEqual([]);
    expect(isEmptySession(empty)).toBe(true);
    const nothing = { ...empty, buildings: [{ id: 'osm/1', dx: 0, dz: 0, yaw: 0 }] };
    expect(describeSession(nothing)).toEqual([]);
    expect(isEmptySession(nothing)).toBe(false);
  });
});

describe('editor minimap frame', () => {
  const frame = { x0: -4600, z0: -4600, size: 9200 };
  test('world points map to fractions of the image and back', () => {
    expect(toMap(frame, -4600, -4600)).toEqual([0, 0]);
    expect(toMap(frame, 4600, 4600)).toEqual([1, 1]);
    expect(toMap(frame, 0, 0)).toEqual([0.5, 0.5]);
    expect(toMap(frame, 560, 560).map(v => v.toFixed(6))).toEqual(['0.560870', '0.560870']);
    const [x, z] = fromMap(frame, 0.25, 0.75);
    expect([x, z]).toEqual([-2300, 2300]);
    const back = fromMap(frame, ...toMap(frame, 123.4, -567.8));
    expect(back[0]).toBeCloseTo(123.4, 9);
    expect(back[1]).toBeCloseTo(-567.8, 9);
  });
  test('mapFrame takes the terrain grid as the drive HUD does', () => {
    const terrain = { x0: -10, z0: 20, cell: 5, n: 4, heights: [[0, 0, 0, 0, 0]] } as never;
    expect(mapFrame(terrain)).toEqual({ x0: -10, z0: 20, size: 20 });
  });
  test('the view marker never shrinks to nothing on the canvas', () => {
    expect(viewSpanPx(frame, 480, 0)).toBe(8);
    expect(viewSpanPx(frame, 480, 920)).toBe(48);
  });
});

describe('editor redo', () => {
  test('redo brings back an undone change; a new change drops the redo history', () => {
    const s = new Session();
    s.beginChange();
    s.apply('osm/1', { dx: 1, dz: 0, yaw: 0 });
    s.endChange();
    s.beginChange();
    s.apply('osm/2', { dx: 0, dz: 2, yaw: 0 });
    s.endChange();
    expect(s.canRedo).toBe(false);
    expect(s.undo()).toBe(true);
    expect(s.value.buildings.map(b => b.id)).toEqual(['osm/1']);
    expect(s.canRedo).toBe(true);
    expect(s.redo()).toBe(true);
    expect(s.value.buildings.map(b => b.id)).toEqual(['osm/1', 'osm/2']);
    expect(s.canRedo).toBe(false);
    s.undo();
    s.beginChange();
    s.apply('osm/3', { dx: 3, dz: 0, yaw: 0 });
    s.endChange();
    expect(s.canRedo).toBe(false);
    expect(s.redo()).toBe(false);
  });
  test('a change is open from beginChange to endChange', () => {
    const s = new Session();
    expect(s.inChange).toBe(false);
    s.beginChange();
    expect(s.inChange).toBe(true);
    s.endChange();
    expect(s.inChange).toBe(false);
  });
  test('two steps in one open change undo together', () => {
    const s = new Session();
    s.beginChange();
    s.apply('osm/1', { dx: 1, dz: 0, yaw: 0 });
    s.apply('osm/1', { dx: 2, dz: 0, yaw: 0 });
    s.endChange();
    s.undo();
    expect(s.value.buildings).toEqual([]);
  });
});

describe('editor minimap window', () => {
  const frame = { x0: -4600, z0: -4600, size: 9200 };
  test('the window is centred on the camera in the middle of the map', () => {
    const w = windowAt(frame, 560, 560, 2200);
    expect([w.x0, w.z0, w.size]).toEqual([-540, -540, 2200]);
  });
  test('at the edge of the world the window slides inside instead of leaving the map', () => {
    const w = windowAt(frame, 4500, -4500, 2200);
    expect([w.x0, w.z0, w.size]).toEqual([2400, -4600, 2200]);
    // Every point of the window is on the image.
    for (const [fx, fz] of [
      [0, 0],
      [1, 1],
    ] as const) {
      const [x, z] = fromMap(w, fx, fz);
      const m = toMap(frame, x, z);
      expect(m[0]).toBeGreaterThanOrEqual(0);
      expect(m[0]).toBeLessThanOrEqual(1);
      expect(m[1]).toBeGreaterThanOrEqual(0);
      expect(m[1]).toBeLessThanOrEqual(1);
    }
  });
});
