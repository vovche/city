import { inspecting, type Phase } from './encounter';
import type { Encounter } from './roadside';

// Only count time that the character can actually use to comply.
export const DOCUMENT_S = 16;
export const RETURN_S = 3;
export const DANGER_S = 5;
const GATE_CALL_M = 23;
const VAN_CALL_M = 15;
const TRACK_M = 6;
const MAX_CALL_HEIGHT_M = 1.55;
const ROLLBACK_M = 3.65;
const BYPASS_M = 2.4;

export interface DemandFrame {
  phase: Phase;
  kind: Encounter;
  queued: boolean;
  paused: boolean;
  driving: boolean;
  ahead: number;
  side: number;
  height: number;
  distance: number;
}

export type Notice = {
  kind: 'return' | 'card' | 'stop';
  seconds: number;
};

export function createDemand() {
  let closest = Infinity;
  let answering = 0;
  let retreat = 0;
  let ignored = false;
  let notice: Notice | null = null;
  function step(dt: number, f: DemandFrame) {
    if (ignored) return false;
    if (!inspecting(f.phase) || f.phase === 'checking') {
      notice = null;
      answering = retreat = 0;
      return false;
    }
    if (f.paused || dt <= 0) return false;
    if (f.queued && f.ahead < 0) {
      // Waiting behind a bus cannot consume the player's time. Keep track
      // of the approach in case a driver uses the other lane to bypass it.
      notice = null;
      closest =
        f.driving &&
        f.distance <= GATE_CALL_M &&
        Math.abs(f.side) <= TRACK_M &&
        Math.abs(f.height) <= MAX_CALL_HEIGHT_M
          ? f.distance
          : Infinity;
      retreat = 0;
      return false;
    }
    const card = f.phase === 'card';
    const contact = card || f.phase === 'approach';
    const limit = f.kind === 'gate' ? GATE_CALL_M : VAN_CALL_M;
    if (!Number.isFinite(closest)) {
      // Passing on a parallel road or walking past a distant van is not a refusal.
      if (
        !contact &&
        (!f.driving ||
          f.distance > limit ||
          f.ahead >= 0 ||
          Math.abs(f.side) > TRACK_M ||
          Math.abs(f.height) > MAX_CALL_HEIGHT_M)
      )
        return false;
    }
    closest = Math.min(closest, f.distance);
    const leaving = !contact && (f.distance > closest + ROLLBACK_M || f.ahead > BYPASS_M);
    if (leaving) {
      retreat += dt;
      notice = { kind: 'return', seconds: Math.max(0, RETURN_S - retreat) };
    } else {
      retreat = 0;
      if (card) answering += dt;
      notice = card
        ? { kind: 'card', seconds: Math.max(0, DOCUMENT_S - answering) }
        : { kind: 'stop', seconds: 0 };
    }
    ignored = answering >= DOCUMENT_S || retreat >= RETURN_S;
    return ignored;
  }
  return {
    step,
    get notice() {
      return notice;
    },
  };
}
