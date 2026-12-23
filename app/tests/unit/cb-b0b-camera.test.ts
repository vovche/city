import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import {
  ALTITUDE_MAX_M,
  ALTITUDE_MIN_M,
  BOOKMARK_FADE_S,
  BOOKMARKS,
  HIGH_TILT_ALTITUDE_M,
  LOW_TILT_MAX_ALTITUDE_M,
  LOW_TILT_RAD,
  ROOF_CLEARANCE_M,
  START_ALTITUDE_M,
  TILT_MIN_RAD,
  zoomedAltitude,
  easedAltitude,
  resolveAltitude,
  tiltForAltitude,
  type ClearanceQuery,
} from '../../src/build/city-camera';
import { createRtsCamera } from '../../src/build/rts-camera';
import { heightfieldTopAt, type HeightfieldMeta } from '../../src/render/city-heightfield';

const terrain = (): number => 0;
const canvas = {
  getBoundingClientRect: () => ({ left: 0, top: 0 }),
} as unknown as HTMLCanvasElement;

function camera() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const rts = createRtsCamera(scene, canvas);
  rts.setHeightAt(terrain);
  rts.setTopAt(terrain);
  return {
    rts,
    close: () => {
      scene.dispose();
      engine.dispose();
    },
  };
}

describe('B0b altitude camera curve', () => {
  test('bookmarks are F1-F4 at 1500 / 400 / 120 / 20 m', () => {
    expect(BOOKMARKS.map(b => [b.key, b.id, b.altitudeM])).toEqual([
      ['F1', 'map', 1500],
      ['F2', 'district', 400],
      ['F3', 'quarter', 120],
      ['F4', 'street', 20],
    ]);
    expect(ALTITUDE_MIN_M).toBe(20);
    expect(ALTITUDE_MAX_M).toBe(3000);
    expect(START_ALTITUDE_M).toBeGreaterThanOrEqual(ALTITUDE_MIN_M);
    expect(ROOF_CLEARANCE_M).toBe(5);
  });

  test('tilt is near vertical above 800 m and falls smoothly to 70 deg at 15-30 m', () => {
    expect(tiltForAltitude(LOW_TILT_MAX_ALTITUDE_M)).toBeCloseTo(LOW_TILT_RAD, 9);
    expect(tiltForAltitude(15)).toBeCloseTo(LOW_TILT_RAD, 9);
    expect(LOW_TILT_RAD).toBeCloseTo((70 * Math.PI) / 180, 9);
    expect(tiltForAltitude(HIGH_TILT_ALTITUDE_M)).toBeCloseTo(TILT_MIN_RAD, 9);
    expect(tiltForAltitude(1500)).toBeCloseTo(TILT_MIN_RAD, 9);
    expect(tiltForAltitude(3000)).toBeCloseTo(TILT_MIN_RAD, 9);
    const samples = [20, 30, 60, 120, 250, 400, 800, 1500, 3000].map(tiltForAltitude);
    for (let i = 1; i < samples.length; i++)
      expect(samples[i]!).toBeLessThanOrEqual(samples[i - 1]!);
    expect(samples[2]!).toBeLessThan(samples[1]!);
    expect(samples[6]!).toBeLessThan(samples[5]!);
    for (const tilt of samples) {
      expect(tilt).toBeGreaterThanOrEqual(TILT_MIN_RAD);
      expect(tilt).toBeLessThanOrEqual(LOW_TILT_RAD);
    }
  });

  test('wheel zoom changes altitude by 1.18 per notch and clamps to 20..3000 m', () => {
    expect(zoomedAltitude(450, -1)).toBeCloseTo(450 / 1.18, 9);
    expect(zoomedAltitude(450, 1)).toBeCloseTo(450 * 1.18, 9);
    expect(zoomedAltitude(20, -1)).toBe(20);
    expect(zoomedAltitude(3000, 1)).toBe(3000);
    expect(zoomedAltitude(100, 0)).toBe(100);
  });

  test('bookmark altitude fades smoothly over 0.4 s', () => {
    expect(BOOKMARK_FADE_S).toBe(0.4);
    expect(easedAltitude(20, 1500, 0)).toBe(20);
    expect(easedAltitude(20, 1500, 0.4)).toBe(1500);
    expect(easedAltitude(20, 1500, 0.2)).toBeCloseTo(760, 6);
    expect(easedAltitude(20, 1500, 99)).toBe(1500);
    expect(easedAltitude(20, 1500, 0, 0)).toBe(1500);
  });

  test('clearance raises altitude to 5 m above the tallest roof under the camera', () => {
    const flat: ClearanceQuery = {
      requestedM: 20,
      targetX: 100,
      targetZ: 100,
      targetGroundM: 0,
      alpha: 0,
      tiltOffset: 0,
      topAt: () => 39,
    };
    const above = resolveAltitude(flat);
    expect(above).toBeGreaterThanOrEqual(39 + ROOF_CLEARANCE_M);
    // The camera really moves farther out when raised, so the solver must keep the bound there too.
    const beta = tiltForAltitude(above);
    const horizontal = (above - 1) * Math.tan(beta);
    expect(flat.targetGroundM + above).toBeGreaterThanOrEqual(39 + ROOF_CLEARANCE_M);
    expect(horizontal).toBeGreaterThan(0);
    const hill = resolveAltitude({ ...flat, topAt: () => 30, targetGroundM: 10 });
    expect(hill).toBeGreaterThanOrEqual(30 + ROOF_CLEARANCE_M - 10);
    expect(resolveAltitude({ ...flat, topAt: () => 0 })).toBe(20);
  });
});

describe('B0b RTS altitude camera', () => {
  test('starts at a sensible altitude and clamps to 20..3000 m at 20 m with the low tilt', () => {
    const { rts, close } = camera();
    try {
      rts.focus(100, 200);
      expect(rts.altitude).toBe(START_ALTITUDE_M);
      expect(rts.camera.position.y).toBeCloseTo(START_ALTITUDE_M, 6);
      rts.setAltitude(5);
      expect(rts.altitude).toBe(20);
      expect(rts.beta).toBeCloseTo(tiltForAltitude(20), 6);
      expect(rts.camera.position.y).toBeCloseTo(20, 6);
      rts.setAltitude(9999);
      expect(rts.altitude).toBe(3000);
      expect(rts.beta).toBeCloseTo(TILT_MIN_RAD, 6);
      expect(rts.camera.position.y).toBeCloseTo(3000, 6);
    } finally {
      close();
    }
  });

  test('goAltitude fades to the same target point over the configured duration', () => {
    const { rts, close } = camera();
    try {
      rts.focus(100, 200);
      rts.setAltitude(20);
      const tx = rts.target.x;
      const tz = rts.target.z;
      rts.goAltitude(1500, BOOKMARK_FADE_S);
      rts.update(0.1, { panX: 0, panZ: 0, turn: 0 });
      rts.update(0.1, { panX: 0, panZ: 0, turn: 0 });
      expect(rts.altitude).toBeGreaterThan(20);
      expect(rts.altitude).toBeLessThan(1500);
      expect([rts.target.x, rts.target.z]).toEqual([tx, tz]);
      expect(rts.camera.position.y).toBeCloseTo(rts.altitude, 6);
      rts.update(0.1, { panX: 0, panZ: 0, turn: 0 });
      rts.update(0.1, { panX: 0, panZ: 0, turn: 0 });
      expect(rts.altitude).toBeCloseTo(1500, 6);
      expect(rts.beta).toBeCloseTo(TILT_MIN_RAD, 6);
      expect(rts.camera.position.y).toBeCloseTo(1500, 6);
      expect([rts.target.x, rts.target.z]).toEqual([tx, tz]);
    } finally {
      close();
    }
  });

  test('the 5 m roof bound holds in the live camera and releases when the roof is gone', () => {
    const { rts, close } = camera();
    try {
      rts.setTopAt(() => 39);
      rts.focus(100, 200);
      rts.setAltitude(20);
      expect(rts.altitude).toBeGreaterThanOrEqual(44);
      expect(rts.camera.position.y).toBeGreaterThanOrEqual(44 - 1e-6);
      rts.setTopAt(() => 0);
      expect(rts.altitude).toBeCloseTo(20, 6);
    } finally {
      close();
    }
  });

  test('manual tilt moves the curve as an offset and survives an altitude change', () => {
    const { rts, close } = camera();
    try {
      rts.setAltitude(20);
      rts.dragTilt(0, -20);
      const offset = rts.beta - tiltForAltitude(20);
      expect(offset).toBeLessThan(0);
      rts.setAltitude(400);
      expect(rts.beta - tiltForAltitude(400)).toBeCloseTo(offset, 6);
      expect(rts.alpha).toBe(0);
    } finally {
      close();
    }
  });

  test('wheel zoom changes the height and clamps at both ends without a cursor anchor', () => {
    const { rts, close } = camera();
    try {
      rts.setAltitude(100);
      rts.zoom(-1);
      expect(rts.altitude).toBeCloseTo(100 / 1.18, 6);
      rts.zoom(1);
      expect(rts.altitude).toBeCloseTo(100, 6);
      rts.setAltitude(3000);
      rts.zoom(1);
      expect(rts.altitude).toBe(3000);
      rts.setAltitude(20);
      rts.zoom(-1);
      expect(rts.altitude).toBe(20);
    } finally {
      close();
    }
  });
});

describe('B0b heightfield roof bound', () => {
  const meta: HeightfieldMeta = {
    image: 'heightfield.png',
    size: 2,
    x0: 0,
    z0: 0,
    width: 100,
    depth: 100,
    heightScale: 0.25,
    groundMin: 50,
    groundRange: 100,
  };
  const bytes = (r: number, g: number): Uint8Array => {
    const rgba = new Uint8Array(2 * 2 * 4);
    for (let i = 0; i < 4; i++) {
      rgba[i * 4] = r;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 3] = 255;
    }
    return rgba;
  };

  test('top is terrain plus the R-channel building height, null outside the map', () => {
    const rgba = bytes(40, 51);
    // ground = 50 + 51/255*100 = 70; building = 40 * 0.25 = 10; top = 80.
    expect(heightfieldTopAt(meta, rgba, 50, 50)).toBeCloseTo(80, 6);
    expect(heightfieldTopAt(meta, rgba, 0, 0)).toBeCloseTo(80, 6);
    expect(heightfieldTopAt(meta, rgba, -1, 50)).toBeNull();
    expect(heightfieldTopAt(meta, rgba, 50, 101)).toBeNull();
    expect(heightfieldTopAt(meta, bytes(0, 0).slice(4), 50, 50)).toBeNull();
  });
});
