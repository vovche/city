// Street furniture: taking a merged tile apart, breaking a thing, and putting it back.
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { createBrokenProps, type BrokenProps } from '../../src/destruction/broken-props';
import { createDrivenBody, readDriven } from '../../src/destruction/driven-body';
import type { CrashEffects } from '../../src/destruction/crash-effects';
import { createPropIndex, type TileThing } from '../../src/destruction/prop-index';
import { propFamily } from '../../src/destruction/prop-families';
import { createRigidBody, stepRigidBody } from '../../src/destruction/rigid-body';
import { shardSource } from '../../src/destruction/prop-sources';
import { readShard, sliceShard, VERTEX } from '../../src/destruction/shards';
import { createSolidContacts } from '../../src/destruction/solid-contacts';
import { createTreeTrunks } from '../../src/destruction/tree-trunks';
import { createVehicleState } from '../../src/drive/vehicle-dynamics';
import { rememberBatchParts } from '../../src/render/batch-parts';
import { createLampSites, setLampDown } from '../../src/render/lamps/lamp-sites';
import { casterRevision } from '../../src/render/sun/caster-revision';

type V3 = [number, number, number];
/** Two triangles, as the map generator writes them. */
const quad = (a: V3, b: V3, c: V3, d: V3): V3[] => [a, b, c, a, c, d];
const panel = (x0: number, x1: number, z: number, height: number): V3[] =>
  quad([x0, 0, z], [x1, 0, z], [x1, height, z], [x0, height, z]);
const post = (x: number, z: number, half: number, height: number): V3[] => [
  ...quad([x - half, 0, z], [x + half, 0, z], [x + half, height, z], [x - half, height, z]),
  ...quad([x, 0, z - half], [x, 0, z + half], [x, height, z + half], [x, height, z - half]),
];

let scene: Scene;
let tile: Mesh[];
beforeEach(() => {
  scene = new Scene(new NullEngine());
  tile = [];
});
afterEach(() => scene.dispose());

function addMesh(material: string, corners: V3[]): Mesh {
  const mesh = new Mesh(`static/okhtyrka/${material}`, scene);
  const data = new VertexData();
  data.positions = corners.flat();
  data.normals = corners.flatMap(() => [0, 0, 1]);
  data.indices = corners.map((_, i) => i);
  data.applyToMesh(mesh);
  mesh.material = new StandardMaterial(material, scene);
  tile.push(mesh);
  return mesh;
}

/** A street: three fence panels in a row, a pole with a wire to the next one, a lamp, a sign. */
function addStreet(): void {
  addMesh('fence_wood', [
    ...panel(0, 4, 0, 1.5),
    ...panel(4, 8, 0, 1.5),
    ...panel(8, 12, 0, 1.5),
    ...post(0, 0, 0.08, 1.7),
    ...post(4, 0, 0.08, 1.7),
  ]);
  addMesh('pole_wood', [...post(20, 5, 0.12, 7.4), ...post(50, 5, 0.12, 7.4)]);
  addMesh('wire', [
    ...quad([20, 7.2, 5], [35, 6.6, 5], [35, 6.65, 5], [20, 7.25, 5]),
    ...quad([35, 6.6, 5], [50, 7.2, 5], [50, 7.25, 5], [35, 6.65, 5]),
    ...quad([50, 7.2, 5], [80, 7.2, 5], [80, 7.25, 5], [50, 7.25, 5]),
  ]);
  // Lamp and sign parts sit in one merged mesh, as in most tiles.
  const parts: [string, V3[]][] = [
    ['lamp_pole', post(30, -5, 0.08, 6.6)],
    ['lamp_head', panel(29.8, 30.2, -5, 0.2).map(([x, y, z]): V3 => [x, y + 6.55, z])],
    ['grave_granite', post(40, -5, 0.4, 1)],
    ['sign_pole', post(60, -5, 0.045, 2.5)],
    ['awning_red', panel(59, 61, -5.05, 3)],
  ];
  const merged = addMesh(
    'merged',
    parts.flatMap(([, corners]) => corners),
  );
  merged.name = 'outdoor/batch/t0_0/0';
  rememberBatchParts(
    merged,
    parts.map(([material, corners]) => ({ material, indices: corners.length })),
  );
}

function openIndex(world: () => { chunkMeshes: Map<string, Mesh[]> }, props?: BrokenProps) {
  const index = createPropIndex({
    world,
    groundAt: () => 0,
    onTile: things => props?.welcome(things),
  });
  const pump = (): void => {
    for (let i = 0; i < 5; i++) index.pump(0, 0, 1000);
  };
  const all = (): TileThing[] => {
    const found: TileThing[] = [];
    index.forEachNear(40, 0, 60, thing => found.push(thing));
    return found;
  };
  pump();
  return { index, pump, all };
}

const silent: CrashEffects = {
  hit: () => {},
  shake: () => {},
  steam: () => {},
  dust: () => {},
  sound: () => {},
  zap: () => {},
  update: () => {},
  dispose: () => {},
};
const never = { collideCircle: (x: number, z: number) => ({ x, z, hit: false }) };
let looking: boolean;
const createProps = (): BrokenProps => {
  looking = true;
  return createBrokenProps({
    scene,
    quality: 'medium',
    effects: silent,
    walls: never,
    terrainAt: () => 0,
    surfaceAt: () => 0,
    inView: () => looking,
    lampDown: (key, heads) => setLampDown(scene, key, heads),
  });
};
const blow = { dx: 0, dz: -1, mps: 12, x: 0, z: 0 };

test('graves, awnings and shop signs are no toys', () => {
  for (const name of ['grave_granite', 'awning_red', 'shop_sign', 'brick', 'road_asphalt'])
    expect(propFamily(name)).toBeNull();
});

describe('a merged tile', () => {
  test('is taken apart into things', () => {
    addStreet();
    const { all, index } = openIndex(() => ({ chunkMeshes: new Map([['a', tile]]) }));
    const kinds = all()
      .map(thing => thing.kind)
      .sort();
    expect(kinds).toEqual([...Array(5).fill('fence'), 'lamp', 'sign', 'woodPole', 'woodPole']);
    const lamp = all().find(thing => thing.kind === 'lamp')!;
    expect(lamp.parts.length).toBeGreaterThan(1);
    expect(lamp.maxY).toBeCloseTo(6.75);
    const panels = all().filter(thing => thing.kind === 'fence' && thing.box.hu > 1);
    expect(panels.map(thing => thing.box.cx).sort((a, b) => a - b)).toEqual([2, 6, 10]);
    expect(index.pending()).toBe(0);
  });

  test('gives each pole the wires of its spans', () => {
    addStreet();
    const { all } = openIndex(() => ({ chunkMeshes: new Map([['a', tile]]) }));
    const wires = (x: number) =>
      all().find(({ box, kind }) => kind === 'woodPole' && Math.abs(box.cx - x) < 1)!.wires;
    expect(wires(20)).toHaveLength(2);
    expect(wires(50)).toHaveLength(3);
  });
});

describe('a broken thing', () => {
  const uploads: number[][] = [];
  beforeEach(() => {
    uploads.length = 0;
    (
      scene.getEngine() as unknown as {
        updateDynamicIndexBuffer(buffer: unknown, indices: Iterable<number>): void;
      }
    ).updateDynamicIndexBuffer = (_, indices) => void uploads.push([...indices]);
  });
  /** Triangles that still have an area. */
  const drawn = (indices: number[]): number => {
    let count = 0;
    for (let i = 0; i < indices.length; i += 3) if (indices[i] !== indices[i + 1]) count++;
    return count;
  };

  test('leaves the tile, flies, and stands again when nobody looks', () => {
    addStreet();
    const loaded = [...tile[0]!.getIndices()!];
    const props = createProps();
    const { all } = openIndex(() => ({ chunkMeshes: new Map([['a', tile]]) }), props);
    const target = all().find(thing => thing.kind === 'fence' && thing.box.hu > 1)!;
    props.break(target, { ...blow, x: target.box.cx });
    expect(props.has(target)).toBe(true);
    expect(props.count().bodies).toBe(5);
    props.update(1 / 60, { x: 0, z: 0 });
    expect(drawn(uploads.at(-1)!)).toBe(12);
    expect([...tile[0]!.getIndices()!]).toEqual(loaded);
    expect(scene.meshes.filter(mesh => mesh.name.startsWith('debris/'))).toHaveLength(1);
    for (let i = 0; i < 100; i++) props.update(0.5, { x: 300, z: 0 });
    expect(props.has(target)).toBe(true);
    looking = false;
    props.update(0.5, { x: 300, z: 0 });
    expect(props.count()).toEqual({ broken: 0, bodies: 0 });
    expect(uploads.at(-1)!).toEqual(loaded);
    expect(scene.meshes.some(mesh => mesh.name.startsWith('debris/'))).toBe(false);
    props.dispose();
  });

  test('asks for new sun shadows when it goes and when it comes back, not in between', () => {
    addStreet();
    const props = createProps();
    const { all } = openIndex(() => ({ chunkMeshes: new Map([['a', tile]]) }), props);
    const step = (): number => {
      props.update(1 / 60, { x: 0, z: 0 });
      return casterRevision(scene);
    };
    const before = step();
    props.break(
      all().find(thing => thing.kind === 'fence')!,
      blow,
    );
    expect(step()).toBe(before + 1);
    expect(step()).toBe(before + 1);
    props.dispose();
    expect(casterRevision(scene)).toBe(before + 2);
  });

  test('a lamp goes dark, also after its tile was loaded again, and shines when it stands', () => {
    const addLamp = (): void => {
      addMesh('lamp_pole', post(30, -5, 0.08, 6.6));
      addMesh(
        'lamp_head',
        panel(29.8, 30.2, -5, 0.2).map(([x, y, z]): V3 => [x, y + 6.55, z]),
      );
      addMesh(
        'lamp_head',
        panel(59.8, 60.2, -5, 0.2).map(([x, y, z]): V3 => [x, y + 6.55, z]),
      );
    };
    addLamp();
    const chunkMeshes = new Map([['a', tile]]);
    const props = createProps();
    const { all, pump } = openIndex(() => ({ chunkMeshes }), props);
    const sites = createLampSites(scene);
    const shining = (): number[] => {
      sites.refresh();
      return sites.list().map(({ x }) => Math.round(x));
    };
    expect(shining()).toEqual([30, 60]);
    expect(sites.outdated()).toBe(false);
    props.break(
      all().find(thing => thing.kind === 'lamp')!,
      blow,
    );
    expect(sites.outdated()).toBe(true);
    // Its head flies about in the material of the lamps.
    props.update(1 / 60, { x: 0, z: 0 });
    expect(scene.getMeshByName('debris/lamp_head')).not.toBeNull();
    expect(shining()).toEqual([60]);
    tile.forEach(mesh => mesh.dispose());
    tile = [];
    addLamp();
    chunkMeshes.set('a', tile);
    pump();
    expect(shining()).toEqual([60]);
    props.dispose();
    expect(shining()).toEqual([30, 60]);
  });

  test('stays broken when its tile is loaded again', () => {
    addStreet();
    const chunkMeshes = new Map([['a', tile]]);
    const props = createProps();
    const { all, pump } = openIndex(() => ({ chunkMeshes }), props);
    const pole = all().find(thing => thing.kind === 'woodPole')!;
    props.break(pole, blow);
    tile.forEach(mesh => mesh.dispose());
    tile = [];
    addStreet();
    chunkMeshes.set('a', tile);
    uploads.length = 0;
    pump();
    props.update(1 / 60, { x: 0, z: 0 });
    // The pole and its wire are gone from the new meshes too.
    expect(uploads.map(drawn).sort((a, b) => a - b)).toEqual([2, 4]);
    expect(all().some(thing => props.has(thing))).toBe(true);
    props.dispose();
  });

  test('takes a wire along that hangs on two poles, and brings it back with the last', () => {
    addStreet();
    const props = createProps();
    const { all } = openIndex(() => ({ chunkMeshes: new Map([['a', tile]]) }), props);
    const poles = all().filter(thing => thing.kind === 'woodPole');
    for (const pole of poles) props.break(pole, blow);
    const shared = poles[0]!.wires.find(wire => poles[1]!.wires.includes(wire))!;
    expect(shared.hidden).toBe(2);
    props.dispose();
    expect(shared.hidden).toBe(0);
  });
});

describe('the driven car', () => {
  const setup = (speed: number) => {
    addStreet();
    const { all, index } = openIndex(() => ({ chunkMeshes: new Map([['a', tile]]) }));
    const broken: string[] = [];
    const contacts = createSolidContacts({
      forEachThing: index.forEachNear,
      trunksNear: createTreeTrunks(() => [[100, 0, 0, 1, 0, 0]]),
      ignores: thing => broken.includes(thing.key),
      onBreak: ({ key }, _blow, driven) => void broken.push(driven ? key : `shoved:${key}`),
      onStop: () => {},
    });
    const me = createDrivenBody(4.5, 1.8);
    const car = createVehicleState(0);
    car.speed = speed;
    const at = (x: number, z: number) => {
      readDriven(me, { x, z }, car);
      contacts.begin(x, z, 1);
      return me;
    };
    return { contacts, at, broken, all };
  };

  test('goes through a fence and loses a little speed', () => {
    const { contacts, at, broken } = setup(12);
    const me = at(2, 2.2);
    contacts.resolve(me, 1 / 60);
    expect(broken).toHaveLength(1);
    expect(me.vz).toBeLessThan(-9);
    expect(me.vz).toBeGreaterThan(-12);
  });

  test('shoves another car through a fence', () => {
    const { contacts, at, broken } = setup(8);
    const shoved = at(2, 2.2);
    contacts.sweep(shoved);
    expect(broken).toHaveLength(1);
    expect(broken[0]).toStartWith('shoved:');
    expect(shoved.vz).toBeGreaterThan(-8);
  });

  test('is stopped by a pole when it is slow', () => {
    const { contacts, at, broken } = setup(3);
    const me = at(20, 7.2);
    contacts.resolve(me, 1 / 60);
    expect(broken).toHaveLength(0);
    expect(me.vz).toBeGreaterThanOrEqual(0);
    expect(me.z).toBeGreaterThan(7.3);
  });

  test('gets out of a yard by pushing on', () => {
    const { contacts, at, broken } = setup(1);
    for (let i = 0; i < 60; i++) contacts.resolve(at(2, 2.2), 1 / 60);
    expect(broken).toHaveLength(1);
  });

  test('never breaks a tree', () => {
    const { contacts, at, broken } = setup(30);
    const me = at(100, 2.3);
    contacts.resolve(me, 1 / 60);
    expect(broken).toHaveLength(0);
    expect(me.vz).toBeGreaterThan(0);
  });
});

test('a shard takes normals and colours from packed vertices, turned into the world', () => {
  const mesh = addMesh('fence_wood', panel(0, 4, 0, 1.5));
  const count = mesh.getTotalVertices();
  const pack = (kind: string, size: number, type: number, data: Int8Array | Uint8Array): void => {
    const engine = scene.getEngine();
    const options = [false, false, 4, false, 0, size, type, true] as const;
    mesh.setVerticesBuffer(new VertexBuffer(engine, data, kind, ...options, true));
  };
  const normals = new Int8Array(count * 4);
  const colors = new Uint8Array(count * 4);
  for (let v = 0; v < count; v++) {
    normals.set([0, 0, 127, 0], v * 4);
    colors.set([255, 51, v, 0], v * 4);
  }
  pack(VertexBuffer.NormalKind, 3, VertexBuffer.BYTE, normals);
  pack(VertexBuffer.ColorKind, 4, VertexBuffer.UNSIGNED_BYTE, colors);
  mesh.rotation.y = 0.7;
  mesh.scaling.setAll(2);
  mesh.computeWorldMatrix(true);
  const soup = { positions: new Float32Array(count * 3), indices: mesh.getIndices()! };
  const source = { mesh, soup, uvs: null, firstTriangle: 0, triangleCount: 2 };
  const shard = readShard(
    shardSource({ ...source, material: 'fence_wood', family: propFamily('fence_wood')! }),
    [1],
  );
  expect(shard).toHaveLength(3 * VERTEX);
  const [x, y, z] = shard.slice(3, 6) as V3;
  expect([x, y, z].map(value => +value.toFixed(4))).toEqual(
    [Math.sin(0.7), 0, Math.cos(0.7)].map(value => +value.toFixed(4)),
  );
  // The unpacked copy of Babylon says the same as the stored bytes.
  const all = mesh.getVerticesData(VertexBuffer.ColorKind)!;
  const first = soup.indices[3]! * 4;
  shard.slice(8, 12).forEach((value, i) => expect(value).toBeCloseTo(all[first + i]!, 6));
  expect(shard[9]).toBeCloseTo(0.2, 6);
});

test('slicing a panel keeps its area', () => {
  const shard = panel(0, 4, 0, 1.5).flatMap(corner => [...corner, 0, 0, 1, 0, 0, 1, 1, 1, 1]);
  const area = (vertices: number[]): number => {
    let sum = 0;
    for (let t = 0; t < vertices.length; t += VERTEX * 3) {
      const at = (c: number, axis: number): number => vertices[t + c * VERTEX + axis]!;
      sum +=
        Math.abs(
          (at(1, 0) - at(0, 0)) * (at(2, 1) - at(0, 1)) -
            (at(2, 0) - at(0, 0)) * (at(1, 1) - at(0, 1)),
        ) / 2;
    }
    return sum;
  };
  const slices = sliceShard(shard, 1, 0, [1, 2.5]);
  expect(slices.map(area).map(value => +value.toFixed(3))).toEqual([1.5, 2.25, 2.25]);
});

test('a thrown plank lands flat, on the ground, and sleeps', () => {
  const body = createRigidBody({ x: 0, y: 1, z: 0 }, [0.4, 0.75, 0.02], 1, 0, 20);
  Object.assign(body, { vx: 3, vy: 4, vz: -5, wx: 4, wy: 1, wz: 2 });
  let steps = 0;
  while (stepRigidBody(body, 1 / 90, () => 0)) steps++;
  expect(steps).toBeLessThan(9 * 90);
  expect(body.y).toBeGreaterThan(-0.05);
  expect(body.y).toBeLessThan(0.45);
  expect(Math.hypot(body.x, body.z)).toBeGreaterThan(2);
  const [a, b, c] = [body.r[0]!, body.r[3]!, body.r[6]!];
  expect(a * a + b * b + c * c).toBeCloseTo(1, 1);
});
