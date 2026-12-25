// Where the player is, how fast it goes and where he looks: what the tile streamer follows.
import { heightfieldGroundAt } from '../render/city-heightfield';
import type { PageFocus } from './page-policy';
import type { Session } from './session';

/** Speed is measured over this time at least, ms, and smoothed. */
const SAMPLE_MS = 100;
const SMOOTHING = 0.4;
/** Faster than anything in the game: the player was put somewhere else, m/s. */
const JUMP_MPS = 200;

/** The returned object is reused; null until the player is somewhere. */
export function createPageFocus(s: Session, now = () => performance.now()): () => PageFocus | null {
  const focus: PageFocus = { x: 0, z: 0, height: 0, vx: 0, vz: 0, lookX: 0, lookZ: 0 };
  let sampleX = 0;
  let sampleZ = 0;
  let sampleAt = -Infinity;

  function followSpeed(): void {
    const time = now();
    const passed = time - sampleAt;
    if (passed < SAMPLE_MS) return;
    const vx = ((focus.x - sampleX) / passed) * 1000;
    const vz = ((focus.z - sampleZ) / passed) * 1000;
    const jumped = !(Math.hypot(vx, vz) < JUMP_MPS) || sampleAt === -Infinity;
    focus.vx = jumped ? 0 : focus.vx + (vx - focus.vx) * SMOOTHING;
    focus.vz = jumped ? 0 : focus.vz + (vz - focus.vz) * SMOOTHING;
    sampleX = focus.x;
    sampleZ = focus.z;
    sampleAt = time;
  }
  function followLook(): void {
    const m = s.scene.activeCamera?.getViewMatrix().m;
    const x = m ? -m[2]! : 0;
    const z = m ? -m[10]! : 0;
    const flat = Math.hypot(x, z);
    // Straight down every direction is seen alike.
    focus.lookX = flat > 0.3 ? x / flat : 0;
    focus.lookZ = flat > 0.3 ? z / flat : 0;
  }

  return () => {
    const heli = s.heliActive && s.helicopter ? s.helicopter.pose() : null;
    const place = s.respawnFocus ?? heli ?? (s.driveActive && s.drive ? s.drive.pose() : null);
    const flying = !place && !s.walk;
    const at =
      place ?? (flying ? s.free.get() : s.schoolActive && s.current ? s.current : s.walker?.get());
    if (!at) return null;
    focus.x = at.x;
    focus.z = at.z;
    focus.height = heli
      ? heli.altitude
      : flying
        ? Math.max(0, s.free.get().y - (heightfieldGroundAt(s.scene, at.x, at.z) ?? 0))
        : 0;
    followSpeed();
    followLook();
    return focus;
  };
}
