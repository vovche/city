// The long streaks a wet or worn road draws under every light: a ribbon on the ground from below
// the light towards the eye, as bright at each place as the road mirrors there. Pure.
import { LAMP_HEIGHT_M } from '../../light/lamp-glsl';

/** Numbers per corner: x, y, z, across -1..1, red, green, blue. */
export const STREAK_FLOATS = 7;
/** Places along a ribbon; closer together near the light and near the eye. */
export const STREAK_PLACES = 10;
export const MOST_STREAKS = 28;
/** Lights farther than this draw none, m. */
export const STREAK_REACH_M = 140;
/** How blurred the mirror is: a dry road and a wet one. */
const BLUR = { dry: 0.3, wet: 0.075 } as const;
/** Share of the light in the streak: a dry road shows a hint of it. */
const SHARE = { dry: 0.045, wet: 0.05 } as const;
/** Half width under the light, m, and more with distance: the picture of it stays as wide. */
const HALF_WIDTH_M = 0.22;
const WIDTH_PER_M = 0.0055;
/** Brightest a streak gets on the screen. */
const MOST = 0.55;
/** The ribbon ends before the feet of the viewer, m. */
const NEAREST_M = 2.5;

export interface StreakLight {
  x: number;
  y: number;
  z: number;
  /** Colour on the screen. */
  colour: readonly [number, number, number];
  /** Brightness against a street lamp. */
  power: number;
}

export interface StreakGround {
  /** Height of the road, m. */
  heightAt(x: number, z: number): number;
  /** How well the ground mirrors, 0..1: a road does, a lawn does not. */
  mirrorAt(x: number, z: number): number;
}

/**
 * Light that the road sends to the eye from a place `a` m from below the light and `b` m from
 * below the eye. `up`, `eye`: their heights above the road, m.
 */
export function mirrored(a: number, up: number, b: number, eye: number, wet: number): number {
  const toLight = Math.hypot(a, up);
  const toEye = Math.hypot(b, eye);
  const lx = a / toLight;
  const ly = up / toLight;
  const vx = -b / toEye;
  const vy = eye / toEye;
  const half = Math.hypot(lx + vx, ly + vy) || 1;
  const nh = (ly + vy) / half;
  const vh = 1 - Math.max((vx * (lx + vx) + vy * (ly + vy)) / half, 0);
  const blur = BLUR.dry + (BLUR.wet - BLUR.dry) * wet;
  const d = nh * nh * (blur * blur - 1) + 1;
  const spread = (blur * blur) / (d * d);
  const mirror = 0.03 + 0.97 * vh ** 5;
  const hidden = (ly * (1 - blur) + blur) * (vy * (1 - blur) + blur);
  const share = SHARE.dry + (SHARE.wet - SHARE.dry) * wet;
  // A bright point keeps its light in a mirror, a rough road loses it with the distance.
  const lost = (LAMP_HEIGHT_M / (LAMP_HEIGHT_M + 0.12 * toLight)) ** 1.5;
  return (share * spread * mirror * ly * lost) / hidden;
}

/**
 * Writes the ribbons of the lights as triangle strips cut into pairs of corners: place k of a
 * ribbon has the corners 2k and 2k + 1. Returns how many ribbons there are.
 */
export function writeStreaks(
  lights: readonly StreakLight[],
  count: number,
  eye: { x: number; y: number; z: number },
  ground: StreakGround,
  wet: number,
  out: Float32Array,
): number {
  let ribbons = 0;
  const eyeUp = Math.max(eye.y - ground.heightAt(eye.x, eye.z), 0.5);
  for (let i = 0; i < count && ribbons < MOST_STREAKS; i++) {
    const { x, y, z, colour, power } = lights[i]!;
    const dx = eye.x - x;
    const dz = eye.z - z;
    const whole = Math.hypot(dx, dz);
    if (whole < NEAREST_M * 2 || whole > STREAK_REACH_M) continue;
    const fade = 1 - (whole / STREAK_REACH_M) ** 2;
    const at = ribbons * STREAK_PLACES * 2 * STREAK_FLOATS;
    let brightest = 0;
    for (let k = 0; k < STREAK_PLACES; k++) {
      const t = k / (STREAK_PLACES - 1);
      // Even steps on the screen are long ones far from the eye.
      const near = NEAREST_M + (whole - NEAREST_M) * (1 - t) ** 2.2;
      const px = eye.x - (dx * near) / whole;
      const pz = eye.z - (dz * near) / whole;
      const py = ground.heightAt(px, pz);
      const ends = Math.min(k, STREAK_PLACES - 1 - k, 1);
      const light = mirrored(whole - near, Math.max(y - py, 0.3), near, eyeUp, wet);
      const shown = ends * fade * Math.min(light * power, MOST) * ground.mirrorAt(px, pz);
      brightest = Math.max(brightest, shown);
      const half = HALF_WIDTH_M + WIDTH_PER_M * near;
      for (const side of [-1, 1]) {
        const o = at + (k * 2 + Number(side > 0)) * STREAK_FLOATS;
        out[o] = px - ((dz * half) / whole) * side;
        out[o + 1] = py;
        out[o + 2] = pz + ((dx * half) / whole) * side;
        out[o + 3] = side;
        for (let c = 0; c < 3; c++) out[o + 4 + c] = colour[c]! * shown;
      }
    }
    if (brightest > 0.004) ribbons++;
  }
  return ribbons;
}
