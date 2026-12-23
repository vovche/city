// Camera juice: trauma-based screen shake plus a one-shot recoil kick.
// Pure maths, no Babylon: player-camera feeds dt and applies the offsets.
// Trauma (0..1) decays linearly; the visible shake scales with trauma², so
// small hits stay subtle and big ones punch (the classic "Juice it or lose it" model).

/** Peak rotation of the shake at trauma = 1, radians (~1.7°). */
export const SHAKE_MAX_ROT_RAD = 0.03;
/** Trauma lost per second. */
export const SHAKE_DECAY_PER_S = 1.6;
/** Recoil pitch kick recovers with this exponential rate (1/s). */
const KICK_RECOVER_PER_S = 9;
/** Shake oscillation frequency, rad/s (~14 Hz: fast enough to read as a rumble). */
const SHAKE_OMEGA = 88;

export interface ShakeOffsets {
  /** Add to camera yaw, radians. */
  yaw: number;
  /** Add to camera pitch (positive = look up), radians. */
  pitch: number;
  /** Add to camera roll, radians. */
  roll: number;
}

export interface CameraShake {
  /** Adds trauma, clamped to 0..1. */
  addTrauma(amount: number): void;
  /** Instant upward pitch kick that eases back, radians. */
  kick(pitchRad: number): void;
  /** Advances time and returns the offsets to apply this frame (reused object). */
  step(dt: number): Readonly<ShakeOffsets>;
  readonly trauma: number;
  /** Remaining kick, radians. */
  readonly kickRad: number;
}

export function createCameraShake(): CameraShake {
  let trauma = 0;
  let kickRad = 0;
  let clock = 0;
  const out: ShakeOffsets = { yaw: 0, pitch: 0, roll: 0 };
  return {
    addTrauma(amount: number): void {
      trauma = Math.min(1, Math.max(0, trauma + amount));
    },
    kick(pitchRad: number): void {
      kickRad += pitchRad;
    },
    step(dt: number): Readonly<ShakeOffsets> {
      if (dt > 0) {
        clock += dt;
        trauma = Math.max(0, trauma - SHAKE_DECAY_PER_S * dt);
        kickRad *= Math.exp(-KICK_RECOVER_PER_S * dt);
        if (kickRad < 1e-5) kickRad = 0;
      }
      const power = trauma * trauma * SHAKE_MAX_ROT_RAD;
      // Incommensurate frequencies per axis so the motion never visibly loops.
      out.yaw = power * Math.sin(clock * SHAKE_OMEGA);
      out.pitch = power * Math.sin(clock * SHAKE_OMEGA * 1.31 + 1.7) + kickRad;
      out.roll = power * 0.5 * Math.sin(clock * SHAKE_OMEGA * 0.77 + 3.1);
      return out;
    },
    get trauma() {
      return trauma;
    },
    get kickRad() {
      return kickRad;
    },
  };
}
