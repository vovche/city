// The solo player's own topple when a car or a train hits, through the production chain:
// city-impacts decides, the player camera animates the own body and the first-person view.
import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { ThinEngine } from '@babylonjs/core/Engines/thinEngine';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { type PlayerState } from '../../src/game/state';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CAR_DOWN_S, createCityImpacts, type ImpactKind } from '../../src/app/city-impacts';
import { FALL_S } from '../../src/drive/run-over';
import { createPlayerCamera, type PlayerCameraMode } from '../../src/camera/player-camera';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { parseCrowd } from '../../src/render/avatars/crowd-data';
import {
  BOX_MIN,
  BOX_SIZE,
  POSITION_STEPS,
  VERTEX_WORDS,
  WEIGHT_STEPS,
} from '../../src/render/avatars/crowd-format';
import { BONE_FLOATS } from '../../src/render/avatars/crowd-pose';
import { configurePeopleAssetLoader } from '../../src/render/avatars/people-assets';
import { DEFAULT_LOOK } from '../../src/render/avatars/player-look';

const PUBLIC_PEOPLE = resolve(import.meta.dirname, '../../public/people');
const readPeople = (rel: string) => new Uint8Array(readFileSync(resolve(PUBLIC_PEOPLE, rel)));
configurePeopleAssetLoader(async rel => readPeople(rel));

/** Height of a vertex as the crowd shader places it with a row of bones. */
function skinnedY(vertices: Uint32Array, vertex: number, row: Float32Array): number {
  const at = vertex * VERTEX_WORDS;
  const [xy, zn, skin] = [vertices[at]!, vertices[at + 1]!, vertices[at + 2]!];
  const part = (bits: number, axis: number) => BOX_MIN[axis]! + (bits / POSITION_STEPS) * BOX_SIZE;
  const rest = new Vector3(part(xy & 0xffff, 0), part(xy >>> 16, 1), part(zn & 0xffff, 2));
  const first = ((skin >>> 20) & WEIGHT_STEPS) / WEIGHT_STEPS;
  const second = ((skin >>> 26) & WEIGHT_STEPS) / WEIGHT_STEPS;
  const weights = [first, second, 1 - first - second];
  return weights.reduce((y, weight, i) => {
    const o = ((skin >>> (i * 5)) & 31) * BONE_FLOATS;
    const turn = new Quaternion(row[o], row[o + 1], row[o + 2], row[o + 3]);
    const moved = rest.scale(row[o + 7]!).applyRotationQuaternion(turn);
    return y + weight * (moved.y + row[o + 5]!);
  }, 0);
}

const HEIGHT_M = 1.6;
const EYE_M = 1.5;
const FRAME_S = 1 / 60;
const GROUND_Y = 3;

const state: PlayerState = {
  x: 4,
  y: GROUND_Y,
  z: -7,
  yaw: 0.8,
  pitch: 0,
  vy: 0,
  grounded: true,
  buttons: 0,
  lastSeq: 0,
};

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

function rig(mode: PlayerCameraMode) {
  let nowMs = 1000;
  const clock = spyOn(performance, 'now').mockImplementation(() => nowMs);
  const engine = new NullEngine();
  // This fixture inspects WebGL 2 texture uploads.
  Object.defineProperty(engine, 'webGLVersion', { value: 2 });
  const scene = new Scene(engine);
  // The row of bones that would go to the graphics card.
  let rows: Float32Array | null = null;
  const upload = spyOn(engine as ThinEngine, 'updateTextureData');
  upload.mockImplementation((_texture, data) => {
    rows = data as Float32Array;
  });
  scene.useRightHandedSystem = true;
  const cam = createPlayerCamera(scene);
  cam.setMode(mode);
  cleanups.push(() => {
    cam.dispose();
    scene.dispose();
    engine.dispose();
    upload.mockRestore();
    clock.mockRestore();
  });
  const body = () => scene.getMeshByName('player-body') as Mesh;
  /** World position of a point of the body given in metres above the soles when upright. */
  const at = (aboveSoles: number): Vector3 =>
    Vector3.TransformCoordinates(
      new Vector3(0, aboveSoles - HEIGHT_M / 2, 0),
      body().computeWorldMatrix(true),
    );
  const run = (seconds: number): void => {
    for (let i = 0; i < Math.round(seconds / FRAME_S); i++) {
      nowMs += FRAME_S * 1000;
      cam.update(state, state, 1, 0);
    }
  };
  run(0.1);
  return { scene, cam, body, at, run, rows: () => rows };
}

/** The app's wiring of the impact state to the camera. */
function impactsFor(cam: ReturnType<typeof createPlayerCamera>) {
  return createCityImpacts({
    view: { show: () => {}, hide: () => {} },
    onDown: (kind: ImpactKind, direction) => cam.knockDown(kind, direction),
    onUp: () => cam.standUp(),
  });
}

const movingBody = {
  from: { x: state.x, y: GROUND_Y, z: state.z - 3, yaw: 0 },
  to: { x: state.x, y: GROUND_Y, z: state.z, yaw: 0 },
  length: 4,
  width: 2,
  height: 1.5,
};
const walker = { from: state, to: state };

function hit(impacts: ReturnType<typeof impactsFor>, kind: ImpactKind): void {
  impacts.update({
    dt: FRAME_S,
    active: true,
    walker,
    car: null,
    traffic: { forEachMovingCar: v => kind === 'car' && v(movingBody) },
    crossings: { forEachMovingTrain: v => kind === 'train' && v(movingBody) },
  });
}

function play(
  r: ReturnType<typeof rig>,
  impacts: ReturnType<typeof impactsFor>,
  seconds: number,
): void {
  for (let i = 0; i < Math.round(seconds / FRAME_S); i++) {
    r.run(FRAME_S);
    impacts.update({
      dt: FRAME_S,
      active: true,
      walker,
      car: null,
      traffic: null,
      crossings: null,
    });
  }
}

const upright = (r: ReturnType<typeof rig>): void => {
  expect(r.at(HEIGHT_M).y).toBeCloseTo(GROUND_Y + HEIGHT_M, 5);
  expect(r.at(0).x).toBeCloseTo(state.x, 5);
  expect(r.at(0).y).toBeCloseTo(GROUND_Y, 5);
  expect(r.at(0).z).toBeCloseTo(state.z, 5);
};

describe('own avatar knockdown', () => {
  test('a car hit tips the body along the car motion about the feet and raises it in time', () => {
    const r = rig('third');
    const impacts = impactsFor(r.cam);
    const camera = r.cam.camera.position.clone();
    upright(r);
    hit(impacts, 'car');
    play(r, impacts, 0.4);
    const early = r.at(HEIGHT_M).y;
    expect(early).toBeLessThan(GROUND_Y + HEIGHT_M - 0.005);
    expect(early).toBeGreaterThan(GROUND_Y + 1);
    play(r, impacts, FALL_S);
    const head = r.at(HEIGHT_M);
    expect(head.y).toBeLessThan(GROUND_Y + 0.35);
    expect(head.y).toBeGreaterThan(GROUND_Y);
    // Along the car (+z), although the player faces it: never into the bumper.
    expect(head.x - state.x).toBeCloseTo(0, 1);
    expect(head.z - state.z).toBeCloseTo(HEIGHT_M, 1);
    expect(r.at(0).x).toBeCloseTo(state.x, 5);
    expect(r.at(0).z).toBeCloseTo(state.z, 5);
    play(r, impacts, CAR_DOWN_S - 0.4 - FALL_S - 0.15);
    expect(impacts.kind()).toBe('car');
    expect(r.at(HEIGHT_M).y).toBeGreaterThan(GROUND_Y + 1.3);
    play(r, impacts, 0.3);
    expect(impacts.kind()).toBeNull();
    upright(r);
    expect(Vector3.Distance(r.cam.camera.position, camera)).toBeLessThan(1e-6);
  });

  test.each(['third', 'orbit'] as const)(
    '%s view rises above the fallen player, clear of the stopped car, and returns',
    mode => {
      const r = rig(mode);
      const impacts = impactsFor(r.cam);
      const before = r.cam.camera.position.clone();
      const aim = r.cam.get();
      hit(impacts, 'car');
      play(r, impacts, 1.4);
      const view = r.cam.camera.position;
      expect(view.y - GROUND_Y).toBeGreaterThan(4);
      expect(view.y - GROUND_Y).toBeLessThan(4.8);
      // The car stands behind the soles (-z of them): the camera is on the clear side.
      expect(view.z).toBeGreaterThan(state.z);
      const toBody = r
        .at(HEIGHT_M / 2)
        .subtract(view)
        .normalize();
      r.cam.camera.getViewMatrix(true);
      const look = r.cam.camera.getTarget().subtract(view).normalize();
      expect(Vector3.Dot(toBody, look)).toBeGreaterThan(0.98);
      // The reported aim is the player's own, not the overhead shot.
      expect(r.cam.get().yaw).toBeCloseTo(aim.yaw, 5);
      expect(r.cam.get().pitch).toBeCloseTo(aim.pitch, 5);
      expect(r.cam.mode).toBe(mode);
      play(r, impacts, CAR_DOWN_S);
      expect(Vector3.Distance(r.cam.camera.position, before)).toBeLessThan(1e-6);
    },
  );

  test('a hit without a direction tips forward; a later train keeps the lie', () => {
    const r = rig('third');
    r.cam.knockDown('car');
    r.run(1);
    expect(r.at(HEIGHT_M).x - state.x).toBeCloseTo(-Math.sin(state.yaw) * HEIGHT_M, 1);
    expect(r.at(HEIGHT_M).z - state.z).toBeCloseTo(-Math.cos(state.yaw) * HEIGHT_M, 1);
    r.cam.standUp();
    r.cam.knockDown('car', { x: 1, z: 0 });
    r.run(1);
    r.cam.knockDown('train');
    r.run(1);
    expect(r.at(HEIGHT_M).x - state.x).toBeCloseTo(HEIGHT_M, 1);
  });

  test('a train hit keeps the body down until the respawn', () => {
    const r = rig('orbit');
    const impacts = impactsFor(r.cam);
    hit(impacts, 'train');
    play(r, impacts, 4.5);
    expect(r.at(HEIGHT_M).y).toBeLessThan(GROUND_Y + 0.35);
    play(r, impacts, 0.7);
    expect(impacts.kind()).toBeNull();
    upright(r);
  });

  test('first person: the view drops smoothly and comes back exactly', () => {
    const r = rig('first');
    const eye = GROUND_Y + EYE_M;
    r.cam.knockDown('car');
    r.run(0.05);
    expect(r.cam.camera.position.y).toBeGreaterThan(eye - 0.15);
    r.run(1);
    expect(r.cam.camera.position.y).toBeLessThan(eye - 0.7);
    expect(r.cam.camera.position.y).toBeGreaterThan(GROUND_Y + 0.3);
    r.run(CAR_DOWN_S);
    expect(r.cam.camera.position.y).toBeCloseTo(eye, 5);
    upright(r);
  });

  test('mode switches and a character rebuild keep the pose and leave nothing behind', () => {
    const r = rig('third');
    r.cam.knockDown('car');
    r.run(1);
    r.cam.toggle();
    r.cam.setLook({ ...DEFAULT_LOOK, body: 'girl' });
    expect(r.at(HEIGHT_M).y).toBeLessThan(GROUND_Y + 0.35);
    r.run(0.1);
    expect(r.at(HEIGHT_M).y).toBeLessThan(GROUND_Y + 0.35);
    r.cam.standUp();
    // Immediately, without waiting for the next frame.
    upright(r);
    r.cam.setMode('third');
    r.cam.setLook({ ...DEFAULT_LOOK, shirt: 1 });
    r.run(0.1);
    upright(r);
  });

  test.each([
    ['front', undefined],
    ['back', { x: Math.sin(state.yaw), z: Math.cos(state.yaw) }],
  ])('the loaded model lies on its %s: neither sunk nor floating', async (_side, direction) => {
    const r = rig('third');
    r.cam.setHeight(HEIGHT_M);
    r.cam.setLook({ ...DEFAULT_LOOK, back: 'none' });
    for (let i = 0; i < 400 && !r.cam.bodyReady(); i++) {
      await Bun.sleep(5);
      r.run(FRAME_S);
    }
    r.cam.knockDown('train', direction);
    r.run(1);
    const data = await parseCrowd(readPeople('player/youth.bin'), MeshoptDecoder);
    const { parts } = data.manifest.shapes[0]!;
    let low = Infinity;
    for (const name of ['head', DEFAULT_LOOK.top, DEFAULT_LOOK.bottom, DEFAULT_LOOK.shoes]) {
      const { first, count } = parts[name]![0]!;
      for (const vertex of data.indices.subarray(first, first + count))
        low = Math.min(low, skinnedY(data.vertices, vertex, r.rows()!));
    }
    // Face down, only the tips of the shoes dig in.
    expect(low).toBeGreaterThan(GROUND_Y - 0.08);
    expect(low).toBeLessThan(GROUND_Y + 0.06);
  });

  test('the impact state is forwarded to the player camera', () => {
    const app = readFileSync(
      resolve(import.meta.dirname, '../../src/app/player-impacts.ts'),
      'utf8',
    );
    expect(app).toMatch(
      /onDown: \(kind, direction\) => \{[^}]*!s\.driveActive\) s\.playerCamera\.knockDown\(kind, direction\)/,
    );
    expect(app).toMatch(/onUp: \(\) => \{[^}]*playerCamera\.standUp\(\)/);
  });
});
