// Street lamps of the evening city: glowing heads as far as the eye sees, light under the nearest.
import type { Scene } from '@babylonjs/core/scene';
import { createLampGlow, type LampGlow } from './lamp-glow';
import { chooseLamps, LIT_LAMPS, setLitLamps } from './lamp-light';
import { createLampSites } from './lamp-sites';

/** How often arriving and leaving tiles are looked at, frames. */
const REFRESH_FRAMES = 45;
/** The nearest lamps are chosen again after the viewer went this far, m. */
const STEP_M = 4;
/** Lamp light against the light around it: at dusk the street is bright already. */
export const LAMP_LEVEL = { day: 0, dusk: 0.3, night: 1 } as const;

export interface StreetLamps {
  /** 0 is off (`LAMP_LEVEL`). Returns true when surfaces must be compiled again. */
  setLevel(level: number): boolean;
  /** Call before the frame is drawn. */
  update(eye: { x: number; z: number }): void;
  dispose(): void;
}

export function createStreetLamps(scene: Scene): StreetLamps {
  const sites = createLampSites(scene);
  const lit = new Float32Array(LIT_LAMPS * 4);
  let glow: LampGlow | null = null;
  let level = 0;
  let frame = 0;
  let lastX = Number.NaN;
  let lastZ = Number.NaN;

  const setLevel = (next: number): boolean => {
    lastX = Number.NaN;
    level = next;
    const on = next > 0;
    if (on === (glow !== null)) return false;
    glow?.dispose();
    glow = on ? createLampGlow(scene) : null;
    if (glow) glow.show(sites.list());
    setLitLamps(scene, on ? lit : null);
    frame = 0;
    return true;
  };

  return {
    setLevel,
    update({ x, z }) {
      if (!glow) return;
      const due = frame++ % REFRESH_FRAMES === 0 || sites.outdated();
      const changed = due && sites.refresh();
      if (changed) glow.show(sites.list());
      if (!changed && Math.hypot(x - lastX, z - lastZ) < STEP_M) return;
      chooseLamps(sites.list(), x, z, lit, level);
      lastX = x;
      lastZ = z;
    },
    dispose: () => void setLevel(0),
  };
}
