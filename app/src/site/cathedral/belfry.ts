// The Vvedenska belfry stands west of the Pokrovsky cathedral.
import { placement } from '../../../../world/map/assets/churches/vvedenska/asset.json';
import type { Shelter } from '../../audio/listener';
import { kyivClock } from '../../sky/sky-time';

export const BELL_TOWER = { x: placement.x, z: placement.z };
const RADIUS_M = 2000;
/** Compare the rim to the nearest millimetre. Camera world matrices store Float32 positions. */
const ROUNDING_M = 0.0005;
const SOUND_MPS = 343;
const LAST_DELAY_MS = (RADIUS_M / SOUND_MPS) * 1000;
const STRIKES: Readonly<Record<number, number>> = { 8: 8, 12: 12, 18: 6 };
const SPACING_MS = 3000;
const PREFETCH_MS = 8000;
const LATE_MS = 800;
const MINUTE_MS = 60000;

interface Peal {
  startMs: number;
  count: number;
}

/** Read the real Kyiv clock once a minute, early enough to load the first strike. */
export function createPealClock() {
  let minuteMs = -1;
  let peal: Peal | null = null;
  return (nowMs: number): Peal | null => {
    const startMs = Math.floor((nowMs + PREFETCH_MS) / MINUTE_MS) * MINUTE_MS;
    if (startMs !== minuteMs) {
      minuteMs = startMs;
      const { minute, hour } = kyivClock(new Date(startMs));
      const count = minute === 0 ? STRIKES[hour!] : undefined;
      peal = count ? { startMs, count } : null;
    }
    if (!peal) return null;
    const lastMs = startMs + (peal.count - 1) * SPACING_MS;
    return nowMs <= lastMs + LAST_DELAY_MS + LATE_MS ? peal : null;
  };
}

/** The strike's time at the tower is its identity even when the listener moves.
 * Skip old strikes when a tab wakes or the audio device unlocks late. */
export function strikeAt(peal: Peal, nowMs: number, delayS: number): number | null {
  const elapsedMs = nowMs - peal.startMs - delayS * 1000;
  const index = Math.floor(elapsedMs / SPACING_MS);
  if (index < 0 || index >= peal.count || elapsedMs % SPACING_MS > LATE_MS) return null;
  return peal.startMs + index * SPACING_MS;
}

const TRANSMISSION = { open: 1, indoor: 0.48, car: 0.6, helicopter: 0.32 };
const NEAR_GAIN = 0.52;
/** A steady drop in dB, with a quiet but audible strike at the edge. */
const HALF_GAIN_M = 800;
const AIR_RANGE_M = 200;
const AIR_HZ = 11000;
const DISTANT_HZ = 1000;
const SHELTER_HZ = 2200;
const SHELTER_SHARE = 0.75;
const MAX_PAN = 0.72;
const PAN_RANGE_M = 25;

export function bellMix(at: { x: number; z: number }, shelter: Shelter, right?: ArrayLike<number>) {
  const dx = BELL_TOWER.x - at.x;
  const dz = BELL_TOWER.z - at.z;
  const distanceM = Math.hypot(dx, dz);
  if (distanceM > RADIUS_M + ROUNDING_M) return null;
  const side = right ? dx * right[0]! + dz * right[2]! : 0;
  const airHz = DISTANT_HZ + (AIR_HZ - DISTANT_HZ) / (1 + distanceM / AIR_RANGE_M);
  return {
    delayS: distanceM / SOUND_MPS,
    gain: NEAR_GAIN * TRANSMISSION[shelter] * 2 ** (-distanceM / HALF_GAIN_M),
    lowpassHz: shelter === 'open' ? airHz : Math.min(airHz * SHELTER_SHARE, SHELTER_HZ),
    pan: MAX_PAN * Math.max(-1, Math.min(1, side / Math.max(PAN_RANGE_M, distanceM))),
  };
}
