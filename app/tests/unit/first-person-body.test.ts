// The player who looks out of their own body: what of it is drawn, what keeps out of the view, and
// the prints its feet leave.
import { afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { ThinEngine } from '@babylonjs/core/Engines/thinEngine';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { passengerFigurePose } from '../../src/friends/car-key';
import { createPlayerCamera } from '../../src/camera/player-camera';
import { createTread, printKind, type Sole } from '../../src/drive/footprints';
import type { PlayerState } from '../../src/game/state';
import { parseCrowd, rigOf } from '../../src/render/avatars/crowd-data';
import { BONE_FLOATS } from '../../src/render/avatars/crowd-pose';
import { configurePeopleAssetLoader } from '../../src/render/avatars/people-assets';
import { BONE } from '../../src/render/avatars/people-bones';
import { loadClips, loadMoves } from '../../src/render/avatars/people-motion';
import { DEFAULT_LOOK } from '../../src/render/avatars/player-look';
import { outfitOf } from '../../src/render/avatars/player-outfit';
import { createFootprintMarks } from '../../src/render/footprint-marks';

const PUBLIC_PEOPLE = resolve(import.meta.dirname, '../../public/people');
configurePeopleAssetLoader(async rel => new Uint8Array(readFileSync(resolve(PUBLIC_PEOPLE, rel))));

const FRAME_S = 1 / 60;
const GROUND_Y = 3;
const YAW = 0.8;

let engine: NullEngine;
let scene: Scene;
let nowMs: number;
let rows: Float32Array | null;
let rest: Float32Array;
let clock: ReturnType<typeof spyOn>;
beforeAll(async () => {
  const file = new Uint8Array(readFileSync(resolve(PUBLIC_PEOPLE, 'player/youth.bin')));
  rest = rigOf(await parseCrowd(file, MeshoptDecoder), 0);
});
beforeEach(() => {
  rows = null;
  nowMs = 1000;
  clock = spyOn(performance, 'now').mockImplementation(() => nowMs);
  engine = new NullEngine();
  // This fixture inspects WebGL 2 texture uploads.
  Object.defineProperty(engine, 'webGLVersion', { value: 2 });
  scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  // No graphics card takes the rows of bones.
  spyOn(engine as ThinEngine, 'updateTextureData').mockImplementation((_texture, data) => {
    rows = data as Float32Array;
  });
});
afterEach(() => {
  scene.dispose();
  engine.dispose();
  clock.mockRestore();
});

async function rig() {
  const cam = createPlayerCamera(scene);
  let state: PlayerState = {
    x: 4,
    y: GROUND_Y,
    z: -7,
    yaw: YAW,
    pitch: 0,
    vy: 0,
    grounded: true,
    buttons: 0,
    lastSeq: 0,
  };
  const run = (seconds: number, mps = 0, each?: () => void, change: Partial<PlayerState> = {}) => {
    for (let i = 0; i < Math.round(seconds / FRAME_S); i++) {
      nowMs += FRAME_S * 1000;
      const way = mps * FRAME_S;
      state = {
        ...state,
        ...change,
        x: state.x - Math.sin(YAW) * way,
        z: state.z - Math.cos(YAW) * way,
      };
      cam.update(state, state, 1, -1);
      each?.();
    }
  };
  for (let i = 0; i < 400 && !cam.bodyReady(); i++) {
    await Bun.sleep(5);
    run(FRAME_S);
  }
  const mesh = () => scene.getMeshByName('ped-crowd-player')!;
  const drawn = () => mesh().isEnabled();
  const shadow = () => scene.getMeshByName('ped-shadows')!.isVisible;
  const triangles = () => mesh().subMeshes[0]!.indexCount;
  /** A joint as the shader would place it. */
  const joint = (bone: number): Vector3 => {
    const at = bone * BONE_FLOATS;
    const row = rows!;
    const turn = Quaternion.FromArray(row, at);
    return Vector3.FromArray(rest, bone * 3)
      .scaleInPlace(row[at + 7]!)
      .applyRotationQuaternion(turn)
      .addInPlaceFromFloats(row[at + 4]!, row[at + 5]!, row[at + 6]!);
  };
  return { cam, run, drawn, shadow, triangles, joint, at: () => state };
}

/** Place of a point ahead of the player's eyes, m. */
const ahead = (from: { x: number; z: number }, of: { x: number; z: number }): number =>
  -(of.x - from.x) * Math.sin(YAW) - (of.z - from.z) * Math.cos(YAW);

describe('the own body from the first person', () => {
  test('is drawn without its head, in the same clothes, over its own shadow', async () => {
    const r = await rig();
    r.run(0.2);
    expect([r.drawn(), r.shadow()]).toEqual([true, true]);
    const own = r.triangles();
    r.cam.setMode('third');
    r.run(0.2);
    expect(r.drawn()).toBe(true);
    expect(r.triangles()).toBeGreaterThan(own);
    r.cam.setMode('first');
    r.run(0.2);
    expect(r.triangles()).toBe(own);

    const look = { ...DEFAULT_LOOK, body: 'man', hat: 'combat_helmet', mask: 'domino' } as const;
    for (const service of [null, 'police'] as const) {
      const whole = outfitOf(look, service);
      const eyes = outfitOf(look, service, false, true);
      expect(eyes.palette).toEqual(whole.palette);
      expect(whole.parts).toEqual(expect.arrayContaining(eyes.parts));
      expect(eyes.parts).not.toContain('head');
      expect(eyes.parts).not.toContain(look.hat);
      expect(eyes.parts).toContain('hands');
    }
  });

  test('the collar stays behind the eyes standing, walking and running', async () => {
    const r = await rig();
    const sole: Sole = { x: 0, y: 0, z: 0, yaw: 0, lift: 0 };
    for (const mps of [0, 4, 7]) {
      let [back, front] = [Infinity, -Infinity];
      r.run(2, mps, () => {
        for (const foot of [0, 1] as const) {
          r.cam.body.soleAt(foot, sole);
          back = Math.min(back, ahead(r.at(), sole));
          front = Math.max(front, ahead(r.at(), sole));
        }
        const { x, y, z } = r.joint(BONE.neck_01);
        expect(ahead(r.at(), { x, z })).toBeCloseTo(-0.25, 3);
        expect(y).toBeLessThan(r.cam.camera.position.y - 0.05);
      });
      // The feet stay under the player.
      expect(back).toBeGreaterThan(-1.2);
      expect(front).toBeLessThan(0.8);
    }
  });

  test('does not get in the way: a fall, a swim, a move', async () => {
    const r = await rig();
    r.run(0.5, 0, undefined, { swimming: true });
    expect(r.drawn()).toBe(false);
    r.run(0.5, 0, undefined, { swimming: false });
    expect(r.drawn()).toBe(true);

    r.cam.body.hold({ clip: 'idle', timeS: 0 });
    r.run(0.1);
    expect([r.drawn(), r.shadow()]).toEqual([false, true]);
    r.cam.body.hold(null);
    r.run(0.1);
    expect(r.drawn()).toBe(true);

    r.cam.knockDown('lie');
    r.run(1.5);
    expect(r.drawn()).toBe(false);
    r.cam.standUp();
    r.run(0.1);
    expect(r.drawn()).toBe(true);

    r.cam.setBodyVisible(false);
    expect([r.drawn(), r.shadow()]).toEqual([false, false]);
  });

  test('switching to passenger POV keeps the seated body but not the head', async () => {
    const r = await rig();
    await loadMoves(await loadClips());
    const seat = passengerFigurePose(r.at(), 1, { length: 4, width: 1.7, height: 1.5 }, 'samara');
    r.cam.setMode('third');
    r.cam.setPassengerSeat(seat);
    expect(r.drawn()).toBe(true);
    const whole = r.triangles();
    const hips = r.joint(BONE.pelvis);
    r.cam.toggle(); // orbit
    r.cam.toggle(); // first
    r.run(FRAME_S);
    r.cam.setPassengerSeat(seat);
    expect(r.drawn()).toBe(true);
    expect(r.triangles()).toBeLessThan(whole);
    expect(r.joint(BONE.pelvis)).toEqual(hips);
    expect(ahead(r.joint(BONE.neck_01), r.cam.camera.position)).toBeGreaterThan(0.1);
    expect(ahead(hips, r.joint(BONE.calf_r))).toBeGreaterThan(0.2);
    expect(r.joint(BONE.hand_r).y).toBeLessThan(r.cam.camera.position.y);
    r.cam.toggle(); // third
    r.cam.setPassengerSeat(seat);
    expect(r.triangles()).toBe(whole);
    r.cam.setPassengerSeat(null);
    r.cam.setMode('first');
    r.run(0.5);
    expect(r.drawn()).toBe(true);
    expect(ahead(r.at(), r.joint(BONE.neck_01))).toBeCloseTo(-0.25, 3);
  });

  test('waits without dancing before the own eyes', async () => {
    const r = await rig();
    r.run(30);
    expect(r.cam.body.acting()).toBeNull();
    expect(r.drawn()).toBe(true);
  });
});

describe('footprints', () => {
  for (const mode of ['first', 'third'] as const)
    for (const mps of [4, 7])
      test(`${mode} person, ${mps} m/s: the feet come down in turn, evenly`, async () => {
        const r = await rig();
        r.cam.setMode(mode);
        r.run(1, mps);
        const from = r.at();
        const tread = createTread();
        const sole: Sole = { x: 0, y: 0, z: 0, yaw: 0, lift: 0 };
        const steps: { foot: number; m: number }[] = [];
        r.run(4, mps, () => {
          for (const foot of [0, 1] as const) {
            expect(r.cam.body.soleAt(foot, sole)).toBeGreaterThan(1);
            if (!tread.down(foot, sole.lift)) continue;
            steps.push({ foot, m: ahead(from, sole) });
            expect(Math.abs(sole.yaw - YAW)).toBeLessThan(0.3);
            expect(sole.y).toBeCloseTo(GROUND_Y, 3);
          }
        });
        expect(steps.length).toBeGreaterThan(8);
        const gaps = steps.slice(1).map(({ m }, i) => m - steps[i]!.m);
        expect(steps.slice(1).every(({ foot }, i) => foot !== steps[i]!.foot)).toBe(true);
        expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.4);
      });

  test('who stands leaves none', async () => {
    const r = await rig();
    const tread = createTread();
    const sole: Sole = { x: 0, y: 0, z: 0, yaw: 0, lift: 0 };
    let steps = 0;
    r.run(10, 0, () => {
      for (const foot of [0, 1] as const) {
        r.cam.body.soleAt(foot, sole);
        steps += Number(tread.down(foot, sole.lift));
      }
    });
    expect(steps).toBe(0);
  });

  test('only soft ground takes them', () => {
    const at = { paving: false, winter: false, wet: 0 };
    const summer = (surface: Parameters<typeof printKind>[0]['surface'], wet = 0) =>
      printKind({ ...at, surface, wet });
    expect(summer('dirt')).toBe('soil');
    expect(summer('dirt', 1)).toBe('mud');
    expect(summer('mud')).toBe('mud');
    expect([summer('grass'), summer('grass', 1)]).toEqual([null, 'mud']);
    expect([summer('asphalt', 1), summer('gravel', 1), summer(null)]).toEqual([null, null, null]);
    const winter = { ...at, winter: true };
    expect(printKind({ ...winter, surface: 'grass' })).toBe('snow');
    expect(printKind({ ...winter, surface: 'asphalt', paving: true })).toBe('snow');
    expect(printKind({ ...winter, surface: 'asphalt' })).toBeNull();
  });

  test('the oldest give way, and all of them go in time', () => {
    const marks = createFootprintMarks(scene, 3);
    const add = (x: number) =>
      marks.add({ x, y: 0, z: 0, yaw: 0, lift: 0 }, 1, 1, 'snow', 10, () => 5);
    expect(marks.mesh.isEnabled()).toBe(false);
    for (const x of [1, 2, 3, 4]) add(x);
    const at = marks.mesh.getVerticesData('position')!;
    expect(at.length).toBe(3 * 4 * 3);
    const middles = [0, 1, 2].map(i => (at[i * 12]! + at[i * 12 + 3]!) / 2);
    expect(middles.map(Math.round)).toEqual([4, 2, 3]);
    expect(at[1]!).toBeCloseTo(5.012, 5);
    marks.update(9);
    expect(marks.mesh.isEnabled()).toBe(true);
    marks.update(2);
    expect(marks.mesh.isEnabled()).toBe(false);
    add(5);
    marks.clear();
    expect(marks.mesh.isEnabled()).toBe(false);
    marks.dispose();
  });
});
