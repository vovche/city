// How a crash looks, sounds and feels: chips, dust, steam, sound and camera shake by strength.
import type { Scene } from '@babylonjs/core/scene';
import type { AudioEngine } from '../audio/engine';
import { createPuffs, type PuffLook } from '../drive/puffs';
import type { Quality } from '../render/quality-levels';
import { createChips, type ChipKind } from './chips';
import { createCrashSounds, type CrashSound } from './crash-sounds';

/** Chips and puffs alive at once. */
const CHIPS_ALIVE: Record<Quality, number> = { low: 60, medium: 170, high: 340 };
const PUFFS_ALIVE: Record<Quality, number> = { low: 10, medium: 24, high: 40 };
/** Share of the chips of one hit that is made. */
const CHIP_SHARE: Record<Quality, number> = { low: 0.35, medium: 0.75, high: 1.2 };

/** Closing speed of the hardest crash, m/s. */
const FULL_CRASH_MPS = 20;
const SHAKE_TRAUMA = 0.85;
const SHAKE_KICK_RAD = 0.035;
/** Hits that follow each other closer than this do not shake again, s. */
const SHAKE_PAUSE_S = 0.12;

const puff = (
  color: number,
  tint: number,
  toM: number,
  lifeS: number,
  alpha: number,
): PuffLook => ({
  color: [color * tint, color * 0.97 * tint, color * 0.9 * tint],
  lifeS,
  fromM: 0.3,
  toM,
  alpha,
  riseMps: 0.35,
});

export type HitMaterial = 'car' | 'metal' | 'wood' | 'stone' | 'glass' | 'tree' | 'wall';

interface Feel {
  chips: readonly (readonly [ChipKind, number])[];
  sounds: readonly CrashSound[];
  dust: number;
}

const FEEL: Record<HitMaterial, Feel> = {
  car: {
    chips: [
      ['spark', 26],
      ['glass', 20],
      ['flake', 10],
    ],
    sounds: ['metal'],
    dust: 3,
  },
  metal: { chips: [['spark', 22]], sounds: ['clang'], dust: 2 },
  wood: { chips: [['splinter', 22]], sounds: ['wood'], dust: 3 },
  stone: { chips: [['stone', 22]], sounds: ['stone'], dust: 6 },
  glass: { chips: [['glass', 34]], sounds: ['glass'], dust: 1 },
  tree: {
    chips: [
      ['leaf', 34],
      ['splinter', 8],
    ],
    sounds: ['thud', 'wood'],
    dust: 2,
  },
  wall: {
    chips: [
      ['spark', 10],
      ['stone', 14],
    ],
    sounds: ['metal', 'thud'],
    dust: 4,
  },
};
/** Leaves come down from the crown, m above the ground. */
const CROWN_M = 3;

export interface Crash {
  material: HitMaterial;
  x: number;
  y: number;
  z: number;
  /** Where the chips fly, m/s. */
  vx: number;
  vz: number;
  /** Closing speed, m/s. */
  closing: number;
  ground: number;
}

export const strengthOf = (closing: number): number =>
  Math.min(1, Math.max(0, closing / FULL_CRASH_MPS));

export interface CrashEffectsOptions {
  audio: Pick<AudioEngine, 'play'>;
  quality: Quality;
  /** 0…1: daylight on the things that do not glow. */
  light: number;
  jolt(trauma: number, kickRad: number): void;
}

export interface CrashEffects {
  hit(crash: Crash): void;
  /** Shakes the camera of the player who had the crash. */
  shake(closing: number): void;
  /** One puff of steam from a damaged engine. */
  steam(x: number, y: number, z: number, damage: number): void;
  /** Dust where something heavy landed. */
  dust(x: number, y: number, z: number, strength: number): void;
  sound(sound: CrashSound, strength: number): void;
  /** Sparks from a torn wire. */
  zap(x: number, y: number, z: number, ground: number): void;
  update(dt: number): void;
  dispose(): void;
}

export function createCrashEffects(scene: Scene, options: CrashEffectsOptions): CrashEffects {
  const { quality, light, jolt } = options;
  const chips = createChips(scene, CHIPS_ALIVE[quality], light);
  const puffs = createPuffs(scene, 'crash/puffs', PUFFS_ALIVE[quality]);
  const sounds = createCrashSounds(options.audio);
  // Compiled now, not in the middle of the first crash.
  for (const { mesh, material } of [chips, puffs]) material.forceCompilation(mesh);
  const dustLook = puff(0.72, light, 2.4, 1.2, 0.5);
  const steamLook = puff(0.85, light, 1.1, 1.3, 0.3);
  const smokeLook = puff(0.3, light, 1.3, 1.6, 0.42);
  let pause = 0;

  const dust = (x: number, y: number, z: number, strength: number): void => {
    const speed = 1 + strength * 2;
    puffs.emit(
      dustLook,
      x + (Math.random() - 0.5),
      y,
      z + (Math.random() - 0.5),
      (Math.random() - 0.5) * speed,
      (Math.random() - 0.5) * speed,
      0.5 + strength / 2,
    );
  };
  const count = (full: number, strength: number): number =>
    Math.ceil(full * CHIP_SHARE[quality] * (0.25 + 0.75 * strength));

  return {
    hit({ material, x, y, z, vx, vz, closing, ground }) {
      const strength = strengthOf(closing);
      const feel = FEEL[material];
      for (const [kind, full] of feel.chips)
        chips.burst({
          kind,
          count: count(full, strength),
          x,
          y: kind === 'leaf' ? ground + CROWN_M : y,
          z,
          vx: vx * 0.45,
          vy: kind === 'leaf' ? 0 : 1 + strength * 2,
          vz: vz * 0.45,
          spread: 1.5 + strength * 4,
          ground,
        });
      const clouds = Math.round(feel.dust * strength * CHIP_SHARE[quality]);
      for (let i = 0; i < clouds; i++) dust(x, ground, z, strength);
      for (const sound of feel.sounds) sounds.play(sound, strength);
      if (material === 'car' && strength > 0.35) sounds.play('glass', strength * 0.7);
    },
    shake(closing) {
      if (pause > 0) return;
      pause = SHAKE_PAUSE_S;
      const strength = strengthOf(closing);
      jolt(0.12 + strength * SHAKE_TRAUMA, strength * SHAKE_KICK_RAD);
    },
    steam(x, y, z, damage) {
      const look = damage > 0.75 ? smokeLook : steamLook;
      puffs.emit(look, x, y, z, Math.random() - 0.5, Math.random() - 0.5, 0.4 + damage * 0.6);
    },
    dust,
    sound: sounds.play,
    zap(x, y, z, ground) {
      const n = count(26, 1);
      chips.burst({ kind: 'spark', count: n, x, y, z, vx: 0, vy: 0, vz: 0, spread: 3, ground });
      sounds.play('zap', 0.6);
    },
    update(dt) {
      pause -= dt;
      sounds.update(dt);
      chips.update(dt);
      puffs.update(dt);
    },
    dispose() {
      for (const { mesh, material } of [chips, puffs]) {
        mesh.dispose();
        material.dispose();
      }
    },
  };
}
