// Small things that fly off a hit: sparks, glass glitter, splinters, leaves, flakes of paint.
// One mesh with fixed buffers; every chip is one quad.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { hasPageLight, SPARK_SHINE } from '../render/light/page-light-state';
import { effectMaterial, effectMesh, showEffect } from '../drive/effect-mesh';

const GRAVITY_MPS2 = 9.8;
const BOUNCE = 0.35;
const SLIDE_KEEP = 0.6;
/** Last part of the life in which a chip fades away. */
const FADE = 0.25;
/** Highest turn rate, rad/s. */
const TUMBLE_RADPS = 14;

export interface ChipLook {
  colors: readonly (readonly [number, number, number])[];
  /** Half sizes along and across, m. */
  long: number;
  wide: number;
  lifeS: number;
  /** Share of the fall that air takes away: leaves float. */
  float: number;
  /** Shines at night too, and is drawn as a streak along its flight, s of flight. */
  streakS?: number;
}

export const CHIPS = {
  spark: {
    colors: [
      [1, 0.85, 0.45],
      [1, 0.62, 0.18],
      [1, 0.95, 0.75],
    ],
    long: 0.03,
    wide: 0.016,
    lifeS: 0.55,
    float: 0.2,
    streakS: 0.035,
  },
  glass: {
    colors: [
      [0.72, 0.9, 0.95],
      [0.9, 0.97, 1],
      [0.55, 0.78, 0.85],
    ],
    long: 0.045,
    wide: 0.035,
    lifeS: 1.8,
    float: 0,
  },
  splinter: {
    colors: [
      [0.62, 0.45, 0.27],
      [0.48, 0.33, 0.19],
      [0.75, 0.58, 0.38],
    ],
    long: 0.15,
    wide: 0.022,
    lifeS: 2.2,
    float: 0.15,
  },
  leaf: {
    colors: [
      [0.36, 0.52, 0.18],
      [0.5, 0.62, 0.22],
      [0.28, 0.42, 0.16],
    ],
    long: 0.075,
    wide: 0.045,
    lifeS: 3.2,
    float: 0.88,
  },
  flake: {
    colors: [
      [0.28, 0.29, 0.31],
      [0.6, 0.62, 0.64],
      [0.95, 0.5, 0.12],
    ],
    long: 0.06,
    wide: 0.04,
    lifeS: 2,
    float: 0,
  },
  stone: {
    colors: [
      [0.62, 0.6, 0.56],
      [0.5, 0.48, 0.45],
      [0.72, 0.7, 0.66],
    ],
    long: 0.06,
    wide: 0.05,
    lifeS: 2,
    float: 0,
  },
} as const satisfies Record<string, ChipLook>;
export type ChipKind = keyof typeof CHIPS;

export interface ChipBurst {
  kind: ChipKind;
  count: number;
  x: number;
  y: number;
  z: number;
  /** Where the whole burst flies, m/s, and how far the chips stray from it. */
  vx: number;
  vy: number;
  vz: number;
  spread: number;
  /** Ground under the burst, m. */
  ground: number;
}

interface Chip {
  look: ChipLook;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  spin: number;
  heading: number;
  ground: number;
  size: number;
  age: number;
  live: boolean;
}

export interface Chips {
  readonly mesh: Mesh;
  readonly material: Material;
  burst(burst: ChipBurst): void;
  update(dt: number): void;
}

const stray = (spread: number): number => (Math.random() * 2 - 1) * spread;

/** On pages light has no upper end: a spark is brighter than any lit chip. */
const sparkShine = (scene: Scene): number => (hasPageLight(scene) ? SPARK_SHINE : 1);

/** `light` 0…1 darkens everything that does not glow by itself. */
export function createChips(scene: Scene, capacity: number, light: number): Chips {
  const positions = new Float32Array(capacity * 12);
  const colors = new Float32Array(capacity * 16);
  const indices: number[] = [];
  for (let i = 0; i < capacity; i++) {
    const v = i * 4;
    indices.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  const mesh = effectMesh(scene, 'crash/chips', capacity * 4, indices);
  const material = effectMaterial(scene, 'crash/chips', Color3.White());
  mesh.material = material;
  const chips: Chip[] = [];
  let next = 0;

  /** Writes the quad: `a` and `b` are its half axes. */
  const quad = (
    i: number,
    { x, y, z }: Chip,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
  ): void => {
    let p = i * 12;
    for (let corner = 0; corner < 4; corner++) {
      const a = corner === 0 || corner === 3 ? -1 : 1;
      const b = corner < 2 ? -1 : 1;
      positions[p++] = x + ax * a + bx * b;
      positions[p++] = y + ay * a + by * b;
      positions[p++] = z + az * a + bz * b;
    }
  };

  const draw = (i: number, chip: Chip): void => {
    const { look, size } = chip;
    const fade = chip.live ? Math.min(1, (1 - chip.age / look.lifeS) / FADE) : 0;
    for (let c = i * 16 + 3; c < i * 16 + 16; c += 4) colors[c] = fade;
    const speed = Math.hypot(chip.vx, chip.vy, chip.vz);
    if (look.streakS !== undefined && speed > 0.01) {
      const long = (look.long + look.streakS * speed) / speed / 2;
      const eye = scene.activeCamera!.globalPosition;
      // Across the flight and across the view: the streak always shows its face.
      const ex = eye.x - chip.x;
      const ey = eye.y - chip.y;
      const ez = eye.z - chip.z;
      const bx = chip.vy * ez - chip.vz * ey;
      const by = chip.vz * ex - chip.vx * ez;
      const bz = chip.vx * ey - chip.vy * ex;
      const wide = (look.wide * size) / Math.max(1e-6, Math.hypot(bx, by, bz));
      quad(
        i,
        chip,
        chip.vx * long,
        chip.vy * long,
        chip.vz * long,
        bx * wide,
        by * wide,
        bz * wide,
      );
      return;
    }
    const hx = Math.cos(chip.heading);
    const hz = Math.sin(chip.heading);
    const up = Math.sin(chip.angle);
    const flat = Math.cos(chip.angle);
    const long = look.long * size;
    const wide = look.wide * size;
    quad(i, chip, hx * flat * long, up * long, hz * flat * long, -hz * wide, 0, hx * wide);
  };

  const step = (chip: Chip, dt: number): void => {
    const { look } = chip;
    chip.age += dt;
    chip.live = chip.age < look.lifeS;
    const air = Math.exp(-look.float * 4 * dt);
    chip.vx *= air;
    chip.vz *= air;
    chip.vy = (chip.vy - GRAVITY_MPS2 * dt) * air;
    chip.x += chip.vx * dt;
    chip.y += chip.vy * dt;
    chip.z += chip.vz * dt;
    chip.angle += chip.spin * dt;
    if (chip.y > chip.ground || chip.vy > 0) return;
    chip.y = chip.ground;
    chip.vy *= -BOUNCE;
    chip.vx *= SLIDE_KEEP;
    chip.vz *= SLIDE_KEEP;
    chip.spin *= SLIDE_KEEP;
    if (chip.vy > 0.3) return;
    chip.vy = chip.spin = 0;
    chip.angle = 0;
  };

  return {
    mesh,
    material,
    burst({ kind, count, x, y, z, vx, vy, vz, spread, ground }) {
      const look: ChipLook = CHIPS[kind];
      const shine = look.streakS === undefined ? light : sparkShine(scene);
      for (let n = 0; n < count; n++) {
        const chip: Chip = {
          look,
          x: x + stray(0.15),
          y: y + stray(0.15),
          z: z + stray(0.15),
          vx: vx + stray(spread),
          vy: vy + Math.random() * spread,
          vz: vz + stray(spread),
          angle: Math.random() * Math.PI,
          spin: stray(TUMBLE_RADPS),
          heading: Math.random() * Math.PI * 2,
          ground: ground + 0.02,
          size: 0.6 + Math.random() * 0.9,
          age: Math.random() * 0.2 * look.lifeS,
          live: true,
        };
        chips[next] = chip;
        const [r, g, b] = look.colors[Math.floor(Math.random() * look.colors.length)]!;
        for (let c = next * 16; c < next * 16 + 16; c += 4) {
          colors[c] = r * shine;
          colors[c + 1] = g * shine;
          colors[c + 2] = b * shine;
        }
        next = (next + 1) % capacity;
      }
    },
    update(dt) {
      let alive = false;
      for (let i = 0; i < chips.length; i++) {
        const chip = chips[i]!;
        if (!chip.live) continue;
        step(chip, dt);
        alive ||= chip.live;
        draw(i, chip);
      }
      showEffect(mesh, alive, positions, colors);
    },
  };
}
