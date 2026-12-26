// The driven car goes into the river: it sinks with the player, then WASTED. Also keeps the
// floating truck afloat. Rules in drive/water-rules.ts.
import { noiseBurst } from '../audio/synth';
import { createPuffs, type PuffLook } from '../drive/puffs';
import { floats, SINK_DEPTH_M, SINK_S, sinkPose, sinks } from '../drive/water-rules';
import type { Session } from './session';
import { playsRough } from '../render/avatars/player-wardrobe';

const PUFFS = 48;
/** Splashes of the first moment, and bubbles per second after it. */
const SPLASH_PUFFS = 26;
const BUBBLES_PER_S = 14;

const SPLASH: PuffLook = {
  color: [0.86, 0.93, 0.96],
  lifeS: 0.9,
  fromM: 0.25,
  toM: 1.1,
  alpha: 0.85,
  riseMps: 1.6,
};
const BUBBLE: PuffLook = {
  color: [0.8, 0.9, 0.92],
  lifeS: 1.1,
  fromM: 0.08,
  toM: 0.45,
  alpha: 0.7,
  riseMps: 0.25,
};

export interface Sinking {
  active(): boolean;
  /**
   * One frame of the driven car before its physics: true while the river has it, so that the
   * keys do nothing.
   */
  step(dt: number): boolean;
  /** Every frame, whatever the player does: the splashes fade. */
  effects(dt: number): void;
}

export function createSinking(s: Session, wreck: () => void): Sinking {
  const puffs = createPuffs(s.scene, 'bell/splash', PUFFS);
  let t = -1;
  let level = 0;
  let owed = 0;
  s.onDispose(() => {
    puffs.mesh.dispose();
    puffs.material.dispose();
  });

  const splash = (x: number, z: number, look: PuffLook, reach: number): void => {
    const turn = Math.random() * Math.PI * 2;
    const far = Math.random() * reach;
    const dx = Math.cos(turn);
    const dz = Math.sin(turn);
    puffs.emit(look, x + dx * far, level + 0.1, z + dz * far, dx * 1.2, dz * 1.2, 1);
  };

  const start = (x: number, z: number, water: number): void => {
    t = 0;
    owed = 0;
    level = water;
    for (let i = 0; i < SPLASH_PUFFS; i++) splash(x, z, SPLASH, 2.4);
    s.audio.play({ sound: 'splash' }, v => {
      noiseBurst(v, { filter: 'lowpass', fromHz: 3200, toHz: 260, seconds: 0.9, gain: 1 });
      noiseBurst(v, { filter: 'bandpass', fromHz: 500, toHz: 160, q: 4, seconds: 1.6, gain: 0.5 });
    });
  };

  return {
    active: () => t >= 0,
    step(dt) {
      const { drive, drivenCar, fleet } = s;
      if (!drive || !drivenCar || !fleet || !s.driveActive) {
        t = -1;
        return false;
      }
      const { x, y, z, yaw } = drive.pose();
      if (t < 0) {
        const water = s.water?.surfaceAt(x, z) ?? null;
        if (water === null || !sinks(drivenCar.model, y, water)) return false;
        start(x, z, water);
      }
      t += dt;
      const { drop, pitch } = sinkPose(t);
      drivenCar.mesh.rotation.x = -pitch;
      // From the depth that took it, so that a deep bed does not hide the whole sinking.
      fleet.setPose(drivenCar.mesh, x, Math.max(y, level - SINK_DEPTH_M) - drop, z, yaw, 0);
      for (owed += dt * BUBBLES_PER_S; owed >= 1; owed--) splash(x, z, BUBBLE, 1.8);
      if (t >= SINK_S) {
        t = -1;
        wreck();
        s.playerCamera.setHidden(true);
        // A child does not drown: they surface and swim.
        if (playsRough(s.look.body)) s.impacts.drown();
      }
      return true;
    },
    effects(dt) {
      // A floating truck leaves a wake.
      const { drive, drivenCar } = s;
      if (s.driveActive && drive && floats(drivenCar?.model)) {
        const { x, y, z, speed } = drive.pose();
        const water = s.water?.surfaceAt(x, z) ?? null;
        if (water !== null && water > y && Math.abs(speed) > 0.5) {
          level = water;
          for (owed += dt * BUBBLES_PER_S; owed >= 1; owed--) splash(x, z, BUBBLE, 2);
        }
      }
      puffs.update(dt);
    },
  };
}
