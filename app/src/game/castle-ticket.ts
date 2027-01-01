import { HALF_WALL_M, LEAF, WICKET } from '../site/castle-gate/plan';

export const TICKET_KEY = 'bell.castle-gate';
export const FARES = { person: 100, vehicle: 200 } as const;
export type TicketKind = keyof typeof FARES;
export type Ticket = TicketKind | null;

export function localDay(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function readTicket(raw: string | null, day: string): Ticket {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw);
    if (saved?.day === day && (saved.kind === 'person' || saved.kind === 'vehicle'))
      return saved.kind;
  } catch {
    // An interrupted save is no admission.
  }
  return null;
}

export function price(ticket: Ticket, kind: TicketKind): number | null {
  if (ticket === kind || ticket === 'vehicle') return null;
  return FARES[kind] - (ticket ? FARES[ticket] : 0);
}

export interface GateBody {
  out: number;
  south: number;
  inVehicle: boolean;
}

export const SWING_S = { leaves: 2.6, wicket: 0.7 };
type Part = keyof typeof SWING_S;
const WICKET_SOUTH_M = -(WICKET.from + WICKET.to) / 2;
const WALK_M = 5;
const ENTRY = { depthM: 13, halfM: 7 };
const EXIT = { depthM: 15, halfM: 9 };
const KEEP = 1.4;
const WAIT_S = 2;

function near({ out, south, inVehicle }: GateBody, factor: number): boolean {
  if (!inVehicle) return Math.hypot(out + LEAF.inset, south - WICKET_SOUTH_M) <= WALK_M * factor;
  const { depthM, halfM } = out < 0 ? EXIT : ENTRY;
  return Math.abs(out) <= depthM * factor && Math.abs(south) < halfM * factor;
}

/** A new request to open. Holding an open door through the passage is handled by the swing. */
export function gateWish(ticket: Ticket, body: GateBody): Part | null {
  if (!near(body, 1)) return null;
  if (!body.inVehicle) return ticket || body.out < -HALF_WALL_M ? 'wicket' : null;
  return ticket === 'vehicle' || body.out <= -HALF_WALL_M ? 'leaves' : null;
}

function swing(part: Part) {
  let phase = 0;
  let hold = 0;
  let opening = false;
  return {
    value: () => phase * phase * (3 - 2 * phase),
    startOpen() {
      phase = 1;
      opening = true;
      hold = WAIT_S;
    },
    step(dt: number, wanted: boolean, closeBy: boolean, blocked: boolean) {
      // A blockage can reverse a closing door, never unlock a shut one.
      const keep = wanted || (opening && closeBy);
      const forward = keep || (blocked && phase > 0) ? dt : Math.min(dt, hold);
      hold = keep ? WAIT_S : Math.max(0, hold - dt);
      opening = keep || (forward > 0 && forward === dt);
      phase = Math.min(1, phase + forward / SWING_S[part]);
      phase = Math.max(0, phase - (dt - forward) / SWING_S[part]);
    },
  };
}

export function createGateMotion() {
  const leaves = swing('leaves');
  const wicket = swing('wicket');
  return {
    startOpen: leaves.startOpen,
    state: () => ({ leaves: leaves.value(), wicket: wicket.value() }),
    step(dt: number, ticket: Ticket, body: GateBody | null, blocked: boolean) {
      const wish = body && gateWish(ticket, body);
      const closeBy = !!body && near(body, KEEP);
      leaves.step(dt, wish === 'leaves', closeBy && !!body?.inVehicle, blocked);
      wicket.step(dt, wish === 'wicket', closeBy && !body?.inVehicle, blocked);
    },
  };
}
