import { playGate } from '../audio/street';
import {
  createGateMotion,
  localDay,
  price,
  readTicket,
  SWING_S,
  TICKET_KEY,
  type Ticket,
  type TicketKind,
} from '../game/castle-ticket';
import { createGateLeaves, type GateLeaves } from '../site/castle-gate/leaves';
import { FLOOR_Y, fromGate, GATE, HALF_WALL_M, KIOSK } from '../site/castle-gate/plan';
import { createCastleTickets } from '../ui/castle-tickets';
import { createPassage, kioskDistance } from './castle-passage';
import { latch } from './service-latch';
import type { Session } from './session';
import { TOWN } from './town';

const DRAW_M = 260;
const HIDE_M = 320;
const SOLID_M = 60;
const SOUND_M = 40;
const DRIVE_BUTTON_M = 40;
const WALK_BUTTON_M = 14;
const WARNING_M = 9;
const KIOSK_REACH_M = 2.6;
const GATE_REACH_M = 3.5;
const CREEP_MPS = 1;
const STOP = 'Зупиніться, щоб купити квиток';

export interface CastleGate {
  frame(dt: number): void;
  prompt(hint: HTMLElement): boolean;
  toggle(): boolean;
  debug?: {
    ticket(): Ticket;
    state(): { leaves: number; wicket: number };
    buy(kind: TicketKind): boolean;
  };
}

export function createCastleGate(s: Session, storage: Storage | null): CastleGate {
  if (TOWN.id !== 'kamianets' || s.params.mode === 'build')
    return { frame() {}, prompt: () => false, toggle: () => false };

  let day = localDay(new Date());
  let held: Ticket = null;
  try {
    held = readTicket(storage?.getItem(TICKET_KEY) ?? null, day);
  } catch {
    // Storage may be disabled.
  }
  function ticket() {
    const today = localDay(new Date());
    if (day !== today) {
      day = today;
      held = null;
    }
    return held;
  }

  const motion = createGateMotion();
  const passage = createPassage(s);
  let mesh: GateLeaves | null = null;
  let nearby = false;
  let warned = false;
  let leavesDirection = 0;
  let wicketDirection = 0;

  function player() {
    const driving = s.driveActive;
    const pose = driving ? s.drive?.pose() : s.walker?.get();
    if (!pose || s.heliActive || s.site) return null;
    const { x, z } = pose;
    const { out, south } = fromGate(x, z);
    return {
      x,
      z,
      out,
      south,
      inVehicle: driving,
      playing:
        s.walk &&
        !s.editor &&
        !s.stage &&
        (driving || (s.onFoot() && !s.walker!.riding() && !s.walker!.aloft())),
      distance: Math.hypot(x - GATE.x, z - GATE.z),
    };
  }
  type Player = NonNullable<ReturnType<typeof player>>;
  function visible(p: Player) {
    if (!p.playing || p.out < -HALF_WALL_M) return false;
    if (p.inVehicle) return p.distance <= DRIVE_BUTTON_M && ticket() !== 'vehicle';
    return (
      (p.distance <= WALK_BUTTON_M || Math.hypot(p.x - KIOSK.x, p.z - KIOSK.z) <= WALK_BUTTON_M) &&
      !ticket()
    );
  }
  function atOffice() {
    const p = player();
    if (!p?.playing || p.inVehicle || !s.walker!.get().grounded) return false;
    if (kioskDistance(p.x, p.z) <= KIOSK_REACH_M) return true;
    const { leaves, wicket } = motion.state();
    return p.out >= -HALF_WALL_M && p.distance <= GATE_REACH_M && !ticket() && !leaves && !wicket;
  }
  function moving() {
    return s.driveActive && s.drive!.motion().travel >= CREEP_MPS;
  }
  function buy(kind: TicketKind) {
    const due = price(ticket(), kind);
    if (due === null || !s.economy) return 'Квиток уже є';
    if (moving()) return STOP;
    if (!s.economy.ticket(due))
      return `Не вистачає грошей: треба ${due} ₴, є ${s.economy.money()} ₴`;
    held = kind;
    try {
      storage?.setItem(TICKET_KEY, JSON.stringify({ day, kind }));
    } catch {
      // The ticket still works in this session.
    }
    s.economy.say(
      player()?.inVehicle
        ? "Під'їжджайте, брама відчиниться"
        : 'Хвіртка в правій стулці відчиниться сама',
    );
    return null;
  }

  function open() {
    if (s.keyboardOwned()) return false;
    if (moving()) s.economy?.say(STOP);
    else office.open();
    return true;
  }
  const office = createCastleTickets({
    request() {
      const p = player();
      if (p && visible(p)) open();
    },
    owns: on => s.setKeyboardOwner('castle', on),
    ticket,
    buy,
  });
  s.onDispose(() => {
    office.dispose();
    passage.clear();
    mesh?.dispose();
  });

  function draw(leaves: number, wicket: number) {
    const eye = s.scene.activeCamera?.globalPosition;
    if (!eye) return;
    const distance = Math.hypot(eye.x - GATE.x, eye.y - FLOOR_Y, eye.z - GATE.z);
    if (!mesh && distance <= DRAW_M) mesh = createGateLeaves(s.scene);
    if (mesh && distance > HIDE_M) {
      mesh.dispose();
      mesh = null;
    }
    mesh?.set(leaves, wicket);
  }

  return {
    debug: { ticket, state: motion.state, buy: kind => buy(kind) === null },
    toggle: () => atOffice() && open(),
    prompt(hint) {
      if (!atOffice()) return false;
      const text = 'G — квитки до замку';
      if (hint.textContent !== text) hint.textContent = text;
      hint.style.display = '';
      s.touchControls.setCanEnter(true, 'tickets');
      return true;
    },
    frame(dt) {
      const p = player();
      office.show(!!p && visible(p));
      const near = !!p && p.distance <= SOLID_M && !!s.collision;
      let previous = motion.state();
      const arriving = near && !nearby;
      const shut = !previous.leaves && !previous.wicket;
      const blocked = (arriving || !shut) && passage.occupied(shut);
      // On spawn or a jump there may already be a body between the jambs.
      if (arriving && blocked) {
        motion.startOpen();
        previous = motion.state();
      }
      nearby = near;
      const body = near && p.playing ? p : null;
      motion.step(dt, body ? ticket() : null, body, blocked);
      const { leaves, wicket } = motion.state();
      if (near) passage.sync(leaves, wicket);
      else passage.clear();
      draw(leaves, wicket);

      const dl = Math.sign(leaves - previous.leaves);
      const dw = Math.sign(wicket - previous.wicket);
      if (p && p.distance <= SOUND_M) {
        if (dl && dl !== leavesDirection) playGate(s.audio, SWING_S.leaves);
        if (dw && dw !== wicketDirection) latch(s, dw < 0);
      }
      leavesDirection = dl;
      wicketDirection = dw;

      if (!p?.inVehicle || p.distance > WARNING_M * 1.4) warned = false;
      else if (
        !warned &&
        p.playing &&
        p.out >= -HALF_WALL_M &&
        p.distance <= WARNING_M &&
        !leaves &&
        ticket() !== 'vehicle'
      ) {
        warned = true;
        s.economy?.say(
          `Брама зачинена. Квиток на авто — ${price(ticket(), 'vehicle')} ₴, кнопка 🎟 або O`,
        );
      }
    },
  };
}
