// The player and the bus: waiting at a stop, getting on with a ticket, sitting or standing while
// it drives, and getting off at a stop.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { forwardFromYawPitch } from '../camera/pose';
import { busLines, busTime, NETWORK } from '../bus/network';
import {
  boarding,
  freePlace,
  mayAlight,
  otherPlace,
  turnPlace,
  waitText,
  type Passenger,
} from '../bus/ride';
import { placesOf, SHAPES } from '../bus/seats';
import { findExitPlacement, type Ride } from '../drive/onfoot';
import { BUTTON } from '../game/state';
import type { BusAt, BusPose, BusWorld } from './buses';
import type { Session } from './session';

/** A door this near the player can be stepped into, m. */
const DOOR_REACH_M = 3.2;
/** This near the sign the player reads the timetable, m. */
const STOP_REACH_M = 9;
/** The camera's eye over the walker's feet, and over the floor seated or standing, m. */
const EYE_M = 1.5;
const SEATED_EYE_M = 1.25;
const STANDING_EYE_M = 1.68;
/** The view from outside: distance, the height looked at, m. */
const OUTSIDE_M = 15;
const OUTSIDE_AIM_M = 2;
/** How a seat by the window turns the view out, rad. */
const WINDOW_YAW = 0.55;

export interface BusSeat {
  seated: boolean;
  /** Bus floor height under the rider's place, m. */
  floorY: number;
  yaw: number;
}

export interface BusRide {
  aboard(): boolean;
  /** Where the player is, for friends in the same room; null on foot. */
  passenger(): Passenger | null;
  seat(): BusSeat | null;
  where(): BusAt | null;
  /** Aboard a bus that does not stand with open doors: nobody gets at the player. */
  sealed(): boolean;
  /** G: gets on or off. False when there is no bus to do that with. */
  toggle(): boolean;
  frame(): void;
  prompt(hint: HTMLElement | null): void;
}

type Pose = Pick<BusPose, 'x' | 'y' | 'z' | 'yaw' | 'pitch'>;
interface Tick {
  bus: Pose;
  feet: { x: number; z: number };
}

interface Riding extends BusAt {
  place: number;
  previous: Tick;
  current: Tick;
  shownYaw: number;
  buttons: number;
  strafe: number;
  outside: boolean;
}

export function createBusRide(s: Session, world: BusWorld): BusRide {
  let riding: Riding | null = null;
  const say = (text: string): void => s.economy?.say(text);
  const stopName = (id: string): string => NETWORK.stops.find(stop => stop.id === id)!.name;

  /** A point of the bus frame in the world. */
  const inBus = (bus: Pose, x: number, z: number): { x: number; z: number } => ({
    x: bus.x + x * Math.cos(bus.yaw) + z * Math.sin(bus.yaw),
    z: bus.z - x * Math.sin(bus.yaw) + z * Math.cos(bus.yaw),
  });

  const feetOf = (bus: Pose, at: BusAt, place: number): Tick['feet'] & { y: number } => {
    const { x, z, seated } = placesOf(at.line.route.kind)[place]!;
    const eye = seated ? SEATED_EYE_M : STANDING_EYE_M;
    // The nose up lifts the front.
    const y = bus.y + SHAPES[at.line.route.kind].floor + eye - EYE_M - z * Math.sin(bus.pitch);
    return { ...inBus(bus, x, z), y };
  };

  /** The bus with open doors within reach of the walker. */
  const atDoor = (): { at: BusAt; pose: BusPose } | null => {
    const { walker } = s;
    if (!walker || !s.onFoot() || walker.aloft() || walker.riding()) return null;
    const { x, z } = walker.get();
    let best: { at: BusAt; pose: BusPose } | null = null;
    let far = DOOR_REACH_M;
    for (const at of world.near()) {
      const pose = world.pose(at, busTime());
      if (!pose || pose.state.doors < 0.5) continue;
      const { doors, width } = SHAPES[at.line.route.kind];
      for (const door of doors) {
        const spot = inBus(pose, width / 2 + 0.3, door);
        const d = Math.hypot(spot.x - x, spot.z - z);
        if (d < far) [best, far] = [{ at, pose }, d];
      }
    }
    return best;
  };

  const tick: Ride = (input, _dt) => {
    const ride = riding!;
    const { kind } = ride.line.route;
    const pressed = input.buttons & ~ride.buttons;
    const strafe = Math.sign(input.strafe);
    if (pressed & BUTTON.JUMP) ride.place = turnPlace(kind, ride.place);
    if (strafe !== 0 && strafe !== ride.strafe)
      ride.place = otherPlace(
        kind,
        ride.place,
        strafe as 1 | -1,
        placesOf(kind)[ride.place]!.seated,
      );
    ride.buttons = input.buttons;
    ride.strafe = strafe;
    const bus = world.pose(ride, busTime())!;
    const feet = feetOf(bus, ride, ride.place);
    ride.previous = ride.current;
    ride.current = { bus, feet };
    return { ...feet, yaw: input.yaw };
  };

  const outsideView = (on: boolean, bus?: Pose): void => {
    s.playerCamera.setHidden(on);
    if (!on || !bus) return s.playerCamera.setScene(null);
    const { yaw, pitch } = s.input.getLook();
    const way = forwardFromYawPitch(yaw, Math.min(0.15, pitch - 0.18));
    const aim = new Vector3(bus.x, bus.y + OUTSIDE_AIM_M, bus.z);
    const eye = aim.subtract(new Vector3(way[0], way[1], way[2]).scale(OUTSIDE_M));
    s.playerCamera.setScene({ eye, aim });
  };

  /** Ends the ride; `to` is where the player stands then, unless somebody placed them already. */
  const end = (to?: { x: number; z: number; yaw: number }): void => {
    riding = null;
    outsideView(false);
    if (to && s.walker?.riding()) {
      s.walker.place(to.x, to.z, to.yaw);
      s.snapToWalker();
      s.input.setLook(to.yaw, 0);
    }
  };

  /** Beside a door, else wherever there is room beside the bus. */
  const kerb = (bus: Pose, at: BusAt): { x: number; z: number; yaw: number } => {
    const { doors, width, length } = SHAPES[at.line.route.kind];
    for (const door of doors) {
      const spot = inBus(bus, width / 2 + 0.9, door);
      if (s.collision!.isClear(spot.x, spot.z, 0.4)) return { ...spot, yaw: bus.yaw - Math.PI / 2 };
    }
    const car = { ...bus, halfLength: length / 2, halfWidth: width / 2 };
    return findExitPlacement(s.collision!, s.water, car, 4) ?? { x: bus.x, z: bus.z, yaw: bus.yaw };
  };

  const board = ({ at, pose }: { at: BusAt; pose: BusPose }): void => {
    const { route } = at.line;
    const place = freePlace(route.kind, new Set());
    const money = s.economy?.money() ?? Infinity;
    const refusal = boarding(pose.state, money, route.fare, place);
    if (refusal === 'money')
      return say(`Квиток на №${route.number} коштує ${route.fare} ₴, а у вас ${money} ₴`);
    if (refusal || (s.economy && !s.economy.ticket(route.fare))) return;
    const feet = feetOf(pose, at, place!);
    const now: Tick = { bus: pose, feet };
    s.emotes?.stop();
    s.walker!.place(feet.x, feet.z, pose.yaw);
    s.walker!.mount(tick);
    riding = {
      ...at,
      place: place!,
      previous: now,
      current: now,
      shownYaw: pose.yaw,
      buttons: BUTTON.JUMP,
      strafe: 0,
      outside: false,
    };
    s.snapToWalker();
    s.previous = s.current = { ...s.current!, ...feet };
    const side = placesOf(route.kind)[place!]!.x < 0 ? WINDOW_YAW : -WINDOW_YAW;
    s.input.setLook(pose.yaw + side, -0.05);
    say(`Квиток №${route.number}: ${route.fare} ₴. Щасливої дороги!`);
  };

  const getOff = (): void => {
    const ride = riding!;
    const bus = world.pose(ride, busTime())!;
    if (!mayAlight(bus.state)) return say('Двері зачинені — вийти можна лише на зупинці');
    end(kerb(bus, ride));
  };

  const frame = (): void => {
    const ride = riding;
    if (!ride) return;
    // Teleported, knocked out, arrested or off to fly: the player is no passenger any more.
    if (!s.walker?.riding()) return end();
    if (!s.walk || s.site || s.impacts.kind() || s.law?.detained()) {
      return end(kerb(ride.current.bus, ride));
    }
    const at = s.playerCamera.body.at();
    const { previous, current } = ride;
    const dx = current.feet.x - previous.feet.x;
    const dz = current.feet.z - previous.feet.z;
    const span = dx * dx + dz * dz;
    // The bus is drawn between the same two ticks as the camera inside it.
    const t =
      span > 1e-6
        ? Math.max(
            0,
            Math.min(1, ((at.x - previous.feet.x) * dx + (at.z - previous.feet.z) * dz) / span),
          )
        : 1;
    const mix = (a: number, b: number): number => a + (b - a) * t;
    const turn = current.bus.yaw - previous.bus.yaw;
    const yaw = previous.bus.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * t;
    const bus: Pose = {
      x: mix(previous.bus.x, current.bus.x),
      y: mix(previous.bus.y, current.bus.y),
      z: mix(previous.bus.z, current.bus.z),
      yaw,
      pitch: mix(previous.bus.pitch, current.bus.pitch),
    };
    const model = world.model(ride);
    model.root.position.set(bus.x, bus.y, bus.z);
    model.root.rotation.set(bus.pitch, bus.yaw, 0);
    const state = ride.line.state(ride.bus, busTime());
    model.set(state.doors, state.s);
    // The view comes round with the bus.
    const look = s.input.getLook();
    const round = yaw - ride.shownYaw;
    ride.shownYaw = yaw;
    s.input.setLook(look.yaw + Math.atan2(Math.sin(round), Math.cos(round)), look.pitch);
    const outside = s.playerCamera.shown !== 'first';
    if (outside || ride.outside) outsideView(outside, bus);
    ride.outside = outside;
  };

  const onBoardText = (ride: Riding): string => {
    const state = ride.line.state(ride.bus, busTime());
    const entry = ride.line.route.stops[state.next]!;
    const head = `№${ride.line.route.number} → ${entry.towards}`;
    const seated = placesOf(ride.line.route.kind)[ride.place]!.seated;
    const keys = `Пробіл — ${seated ? 'встати' : 'сісти'} · A / D — інше місце · V — вид`;
    if (mayAlight(state))
      return `${head} · «${stopName(entry.stop)}» · G — вийти · відправлення ${waitText(state.left)}`;
    if (state.stop !== null) return `${head} · «${stopName(entry.stop)}» · ${keys}`;
    return `${head} · далі «${stopName(entry.stop)}» ${waitText(state.left)} · ${keys}`;
  };

  /** The buses due at the stop the player stands by. */
  const timetableText = (x: number, z: number): string | null => {
    const stop = NETWORK.stops.find(one => Math.hypot(one.x - x, one.z - z) < STOP_REACH_M);
    if (!stop) return null;
    const time = busTime();
    const due = busLines().flatMap(line =>
      line.route.stops.flatMap((entry, i) =>
        entry.stop === stop.id && stopName(entry.stop) !== entry.towards
          ? [{ line, entry, ...line.nextAt(i, time) }]
          : [],
      ),
    );
    due.sort((a, b) => a.seconds - b.seconds);
    const list = due
      .slice(0, 3)
      .map(
        ({ line, entry, seconds }) =>
          `№${line.route.number} → ${entry.towards} ${waitText(seconds)}, ${line.route.fare} ₴`,
      );
    return `Зупинка «${stop.name}» · ${list.join(' · ')}`;
  };

  return {
    aboard: () => riding !== null,
    passenger: () =>
      riding && { route: riding.line.route.id, bus: riding.bus, place: riding.place },
    seat() {
      if (
        !riding ||
        !s.walker?.riding() ||
        !s.walk ||
        s.site ||
        s.impacts.kind() ||
        s.law?.detained()
      )
        return null;
      const { kind } = riding.line.route;
      const { z, seated } = placesOf(kind)[riding.place]!;
      const { bus } = riding.current;
      return {
        seated,
        floorY: bus.y + SHAPES[kind].floor - z * Math.sin(bus.pitch),
        yaw: bus.yaw,
      };
    },
    where: () => riding,
    sealed: () => riding !== null && !mayAlight(riding.line.state(riding.bus, busTime())),
    toggle() {
      if (riding) {
        getOff();
        return true;
      }
      const door = atDoor();
      if (door) board(door);
      return door !== null;
    },
    frame,
    prompt(hint) {
      if (!hint) return;
      let text: string | null = null;
      let canAct = false;
      if (riding) {
        text = onBoardText(riding);
        canAct = mayAlight(riding.line.state(riding.bus, busTime()));
      } else if (s.onFoot() && s.walker && !s.walker.aloft()) {
        const door = atDoor();
        const { x, z } = s.walker.get();
        if (door) {
          const { route } = door.at.line;
          const towards = route.stops[door.pose.state.next]!.towards;
          text = `G — сісти в №${route.number} → ${towards} · квиток ${route.fare} ₴`;
          canAct = true;
        } else text = timetableText(x, z);
      }
      if (!text) return;
      if (hint.textContent !== text) hint.textContent = text;
      hint.style.display = '';
      if (canAct) s.touchControls.setCanEnter(true);
    },
  };
}
