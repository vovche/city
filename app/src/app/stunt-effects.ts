// What the burning nitro looks and sounds like: flames, a slightly wider view, a roar.
import { NITRO_SOUND_EVERY_S, playNitroRoar, playNitroStart } from '../audio/nitro';
import { createFlames } from '../drive/stunts/flames';
import type { Session } from './session';

/** Extra field of view at full burn, rad, and how fast it opens and closes, 1/s. */
const WIDEN_RAD = 0.14;
const WIDEN_PER_S = 5;

export interface NitroEffects {
  ignite(): void;
  update(
    dt: number,
    burning: boolean,
    pose: { x: number; y: number; z: number; yaw: number },
  ): void;
  off(): void;
  dispose(): void;
}

export function createNitroEffects(s: Session): NitroEffects {
  const flames = createFlames(s.scene);
  const { camera } = s.playerCamera;
  const fov = camera.fov;
  let wide = 0;
  let sound = 0;

  const off = (): void => {
    flames.show(null);
    wide = 0;
    camera.fov = fov;
  };

  return {
    ignite: () => playNitroStart(s.audio),
    update(dt, burning, pose) {
      flames.show(burning ? pose : null);
      wide += ((burning ? 1 : 0) - wide) * (1 - Math.exp(-WIDEN_PER_S * dt));
      camera.fov = fov + WIDEN_RAD * wide;
      sound = burning ? sound - dt : 0;
      if (burning && sound <= 0) {
        sound = NITRO_SOUND_EVERY_S;
        playNitroRoar(s.audio);
      }
    },
    off,
    dispose() {
      off();
      flames.dispose();
    },
  };
}
