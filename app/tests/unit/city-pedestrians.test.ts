// The crowd as the frame loop runs it: when the full bodies are fetched and how often lists are sent.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { Scene } from '@babylonjs/core/scene';
import type { CityCollision } from '../../src/drive/city-collision';
import { GEOMETRY_TEXTURE_WIDTH } from '../../src/render/avatars/crowd-material';
import { configurePeopleAssetLoader } from '../../src/render/avatars/people-assets';
import { createCityPedestrians, type CityPedestrians } from '../../src/render/city-pedestrians';
import type { PedestrianSurface } from '../../src/render/pedestrian-network';
import type { Quality } from '../../src/render/quality-levels';

const STEP_S = 1 / 60;
const EYE = { x: 150, z: 80 };
const collision = {
  isClear: () => true,
  collideCircle: (x: number, z: number) => ({ x, z }),
} as unknown as CityCollision;
const street = (z: number) => ['residential', [[0, z], [300, z]]]; // prettier-ignore
const surface = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: { x0: -500, z0: -500, cell: 10, n: 100, heights: [] },
  buildings: [],
  roads: [street(0), street(30), street(60)],
  regionRoads: [],
} as unknown as PedestrianSurface;

let scene: Scene;
let asked: string[];
let lists: number;
/** Strips of the geometry texture sent in each frame. */
let strips: number[];
let quality: Quality;
let crowd: CityPedestrians;

beforeEach(() => {
  asked = [];
  lists = 0;
  strips = [];
  configurePeopleAssetLoader(path => {
    asked.push(path);
    return Bun.file(resolve(import.meta.dir, '../../public/people', path)).bytes();
  });
  const engine = new NullEngine();
  // This fixture inspects WebGL 2 texture uploads.
  Object.defineProperty(engine, 'webGLVersion', { value: 2 });
  // What the null engine lacks, and the call that sends an index list.
  Object.assign(engine, {
    updateTextureData: (
      _texture: unknown,
      _data: unknown,
      _x: number,
      _y: number,
      width: number,
    ) => {
      if (width === GEOMETRY_TEXTURE_WIDTH) strips[strips.length - 1]!++;
    },
    updateDynamicIndexBuffer: () => void lists++,
  });
  scene = new Scene(engine);
  const camera = new FreeCamera('eye', new Vector3(EYE.x, 1.6, EYE.z), scene);
  camera.computeWorldMatrix();
  const ground = CreateGround('ground', { width: 1000, height: 1000 }, scene);
  ground.material = new StandardMaterial('sidewalk', scene);
});
afterEach(() => {
  crowd.dispose();
  configurePeopleAssetLoader(null);
  scene.getEngine().dispose();
});

function start(level: Quality): void {
  quality = level;
  const sun = new DirectionalLight('sun', new Vector3(1, -1, 0), scene);
  crowd = createCityPedestrians(scene, collision, surface, {
    quality: () => quality,
    time: 'day',
    sun,
  });
}

/** Runs frames while the view turns, with time for the files to arrive between them. */
async function run(frames: number, fromRad = 0, toRad = 0): Promise<void> {
  for (let i = 1; i <= frames; i++) {
    strips.push(0);
    crowd.update(STEP_S, EYE.x, EYE.z, fromRad + ((toRad - fromRad) * i) / frames);
    await Bun.sleep(1);
  }
}

const drawn = (): number => crowd.snapshot().slots.filter(slot => slot.lod !== 'none').length;

/** Runs frames until the files are read and people are drawn. */
async function untilDrawn(): Promise<void> {
  crowd.force(40);
  for (let i = 0; i < 1000 && drawn() === 0; i++) await run(1);
}

test('people stay put during remembrance while the camera can turn and rediscover them', async () => {
  start('low');
  await untilDrawn();
  await run(5);
  const positions = () => [...crowd.people()].map(p => [p.id, p.x, p.z, p.yaw]);
  const before = positions();
  expect(before.length).toBeGreaterThan(0);
  for (let i = 0; i < 40; i++)
    crowd.update(STEP_S, EYE.x, EYE.z, Math.sin(i / 6) * Math.PI, [], null, true);
  expect(positions()).toEqual(before);
  expect(drawn()).toBeGreaterThan(0);
  await run(5);
  expect(positions()).not.toEqual(before);
});

test('low never fetches the full bodies until the quality is raised', async () => {
  start('low');
  await untilDrawn();
  await run(30);
  expect(asked).toEqual(['crowd/crowd.bin', 'clips.bin', 'moves.bin']);
  quality = 'medium';
  await run(1);
  expect(asked.slice(3)).toEqual(['crowd/crowd-near.bin']);
});

test('medium fetches them while loading, before anybody is near or a frame has run', async () => {
  start('medium');
  for (let i = 0; i < 200 && asked.length < 4; i++) await Bun.sleep(5);
  expect(asked).toEqual(['crowd/crowd.bin', 'clips.bin', 'crowd/crowd-near.bin', 'moves.bin']);
  // Then they go to the GPU in strips, one per frame.
  const sent = (): number => strips.filter(count => count > 0).length;
  for (let i = 0; i < 1000 && sent() < 2; i++) await run(1);
  await run(10);
  expect(sent()).toBeGreaterThan(1);
  expect(Math.max(...strips)).toBe(1);
});

test('turning to a street full of people sends a bounded number of lists', async () => {
  start('medium');
  await untilDrawn();
  await run(30);
  expect(drawn()).toBeGreaterThan(20);
  await run(60, Math.PI, Math.PI);
  expect(drawn()).toBeLessThan(10);
  lists = 0;
  await run(90, Math.PI, 0);
  expect(drawn()).toBeGreaterThan(20);
  // The forced people stand in one cone and come into view within about 0.4 s, in ten different
  // frames; a list at most every 0.1 s leaves room for no more than these.
  expect(lists).toBeGreaterThanOrEqual(2);
  expect(lists).toBeLessThanOrEqual(6);
});
