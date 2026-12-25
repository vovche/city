// The bicycle and the scooter in the running game: getting on at G, riding, falling off and getting
// off. The vehicle is left where it stops.
import { findExitPlacement, type Ride } from '../drive/onfoot';
import { spotAt } from '../drive/potholes';
import {
  closingSpeed,
  CRASH_MPS,
  HOLE_MPS,
  spillDrop,
  stepRide,
  type RideState,
} from '../drive/ride-motion';
import type { RideKind } from '../drive/ride-spots';
import type { SurfaceKind } from '../drive/surface-kind';
import { RENTAL } from '../game/economy';
import { BUTTON, type PlayerInput } from '../game/state';
import { createRideModel, METRES_PER_TURN, type RideModel } from '../render/ride-mesh';
import { weatherNow } from '../weather/state';
import { createRideStands, type Vehicle } from './ride-stands';
import type { Session } from './session';

/** Hips of the man the clips and the vehicles were drawn for, m (Humans, human_man). */
export const MAN_HIP_M = 1.039;
/** Reach to a waiting vehicle, m; near ones the body and its moves are fetched in advance. */
const REACH_M = 1.4;
const PRELOAD_M = 25;
const RADIUS_M = 0.45;
const DEEP_M = 0.25;
const PLAY_RATE = 1.6;

export const RIDE_CLIPS = [
  'mount', 'dismount', 'ride_wait', 'bike_ride', 'scooter_start', 'scooter_stop', 'scooter_ride',
] as const; // prettier-ignore
type RideClip = (typeof RIDE_CLIPS)[number];
/** Getting on and off: clip, the part of it that plays, s. */
const ON: Record<RideKind, readonly [RideClip, number, number]> = {
  bicycle: ['mount', 0, 2.5],
  scooter: ['scooter_start', 0, 3.1],
};
const OFF: Record<RideKind, readonly [RideClip, number, number]> = {
  bicycle: ['dismount', 0.5, 3.53],
  scooter: ['scooter_stop', 2.35, 3.63],
};
/** One push of the foot in `scooter_start`; its first moment is a foot on the ground. */
const PUSH_FROM_S = 1;
const PUSH_S = 0.68;
const PUSH_BELOW_MPS = 3.5;
/** Pedals level: coasting. */
const COAST_S = 0.25;

const NAMES: Record<RideKind, string> = { bicycle: 'велосипед', scooter: 'самокат' };

export interface RideView {
  kind: RideKind;
  clip: RideClip;
  timeS: number;
  metres: number;
  steer: number;
  turns: number;
}

export interface Rides {
  riding(): boolean;
  /** Distance to the waiting vehicle within reach of a walker, or null. */
  reach(): number | null;
  /** G: gets on the one within reach, or off. */
  mount(): void;
  leave(): void;
  /** Once a frame. */
  frame(): void;
  prompt(hint: HTMLElement | null): void;
  view(): RideView | null;
  waiting(x: number, z: number, radius: number): Vehicle[];
  setShown(on: boolean): void;
}

interface Ridden {
  vehicle: Vehicle;
  model: RideModel;
  state: RideState;
  phase: 'on' | 'ride' | 'off';
  phaseS: number;
  view: RideView;
  inHole: boolean;
  /** Time since getting on, s: what the rental costs. */
  rideS: number;
}

export function createRides(s: Session): Rides {
  const stands = createRideStands(s);
  let ridden: Ridden | null = null;
  let closest: { vehicle: Vehicle; dist: number } | null = null;

  const kindAt = (x: number, z: number): SurfaceKind => s.surfaceIndex.kindAt?.(x, z) ?? 'asphalt';
  const body = () => s.playerCamera.body;

  /** The vehicle stays where it is; the walker is put there, or at `place`. */
  const end = (place?: { x: number; z: number; yaw: number }): void => {
    if (!ridden) return;
    const { vehicle, model, state } = ridden;
    ridden = null;
    Object.assign(vehicle, { x: state.x, z: state.z, yaw: state.yaw, ridden: false });
    vehicle.leftAt = performance.now() / 1000;
    model.dispose();
    body().hold(null);
    s.playerCamera.borrow(null);
    if (s.walker?.riding()) {
      const at = place ?? state;
      s.walker.place(at.x, at.z, at.yaw);
      s.snapToWalker();
    }
  };

  const spill = (speed: number): void => {
    if (!ridden) return;
    const { x, z, yaw } = ridden.state;
    end({ x, z, yaw });
    body().act('tumble', { firm: true, speed: 1.3 });
    s.vitals?.impact(spillDrop(speed));
  };

  /** Where getting off leaves the feet: at the end of the clip, or anywhere free beside. */
  const stepOff = (): { x: number; z: number; yaw: number } => {
    const { state, vehicle } = ridden!;
    const [clip, , until] = OFF[vehicle.kind];
    const offset = body().placeIn(clip, until);
    const { x, z, yaw } = state;
    if (offset) {
      const at = {
        x: x - Math.cos(yaw) * offset.x - Math.sin(yaw) * offset.z,
        z: z + Math.sin(yaw) * offset.x - Math.cos(yaw) * offset.z,
        yaw,
      };
      if (s.collision!.isClear(at.x, at.z, 0.4)) return at;
    }
    const beside = { x, z, yaw, halfLength: 0.9, halfWidth: 0.3 };
    return findExitPlacement(s.collision!, s.water, beside, 3) ?? { x, z, yaw };
  };

  const drive = (input: PlayerInput, dt: number): void => {
    const ride = ridden!;
    const { state, view, vehicle } = ride;
    const collision = s.collision!;
    const before = { x: state.x, z: state.z };
    const surface = kindAt(state.x, state.z);
    const skid = stepRide(
      vehicle.kind,
      state,
      {
        throttle: input.forward,
        steer: input.strafe,
        sprint: (input.buttons & BUTTON.SPRINT) !== 0,
      },
      surface,
      weatherNow.wet,
      dt,
    );
    const speed = Math.abs(state.speed);
    view.metres += state.speed * dt;
    view.steer = state.steer;
    const clear = collision.collideCircle(state.x, state.z, RADIUS_M);
    const closing = closingSpeed(state, clear.x - state.x, clear.z - state.z);
    state.x = clear.x;
    state.z = clear.z;
    const water = s.water?.surfaceAt(state.x, state.z) ?? null;
    if (water !== null && water - collision.walkHeight(state.x, state.z) > DEEP_M) {
      Object.assign(state, before);
      state.speed = 0;
      if (speed > CRASH_MPS) return spill(speed);
    }
    if (closing > CRASH_MPS) return spill(closing);
    if (closing > 0) state.speed -= Math.sign(state.speed) * Math.min(speed, closing);
    const hole = spotAt(state.x, state.z, kindAt)?.hole ?? false;
    if (hole && !ride.inHole) {
      if (speed > HOLE_MPS) return spill(speed);
      state.speed *= 0.6;
      s.playerCamera.jolt(0.3, 0.02);
    }
    ride.inHole = hole;
    if (skid) return spill(speed);

    const pedalling = input.forward > 0;
    if (vehicle.kind === 'bicycle') {
      if (speed < 0.2) Object.assign(view, { clip: 'ride_wait', timeS: (view.timeS + dt) % 4 });
      else {
        if (pedalling) view.turns += (state.speed * dt) / METRES_PER_TURN;
        view.clip = 'bike_ride';
        view.timeS = pedalling ? ((view.turns % 1) + 1) % 1 : COAST_S;
        if (!pedalling) view.turns = COAST_S;
      }
    } else if (speed < 0.2) Object.assign(view, { clip: 'scooter_start', timeS: PUSH_FROM_S });
    else if (pedalling && speed < PUSH_BELOW_MPS) {
      const at = view.clip === 'scooter_start' ? view.timeS - PUSH_FROM_S : 0;
      Object.assign(view, { clip: 'scooter_start', timeS: PUSH_FROM_S + ((at + dt) % PUSH_S) });
    } else Object.assign(view, { clip: 'scooter_ride', timeS: (view.timeS + dt) % 4 });
  };

  const tick: Ride = (input, dt) => {
    const ride = ridden!;
    const { state, view, vehicle } = ride;
    ride.phaseS += dt * PLAY_RATE;
    ride.rideS += dt;
    s.economy?.charge(vehicle.kind, ride.rideS);
    if (ride.phase !== 'ride') {
      const [clip, from, until] = (ride.phase === 'on' ? ON : OFF)[vehicle.kind];
      Object.assign(view, { clip, timeS: Math.min(until, from + ride.phaseS) });
      if (from + ride.phaseS >= until) {
        if (ride.phase === 'on') {
          ride.phase = 'ride';
          view.timeS = 0;
        } else {
          const place = stepOff();
          // Not from inside the walker's own step.
          queueMicrotask(() => end(place));
        }
      }
    } else drive(input, dt);
    return {
      x: state.x,
      y: s.walker!.groundAt(state.x, state.z),
      z: state.z,
      yaw: state.yaw,
    };
  };

  const reachNow = (): typeof closest => {
    const { walker, collision } = s;
    if (!walker || !collision || s.site || walker.aloft() || walker.riding()) return null;
    const { x, z, grounded } = walker.get();
    if (!grounded) return null;
    let best: typeof closest = null;
    for (const vehicle of stands.near(x, z, PRELOAD_M)) {
      body().preload();
      const dist = Math.hypot(vehicle.x - x, vehicle.z - z);
      if (dist < REACH_M && dist < (best?.dist ?? Infinity)) best = { vehicle, dist };
    }
    return best;
  };

  // After the camera has put the body at its place between two ticks.
  s.scene.onBeforeRenderObservable.add(() => {
    if (!ridden) return;
    const { model, view, vehicle } = ridden;
    const { x, y, z, yaw } = body().at();
    model.root.position.set(x, y, z);
    model.root.rotation.y = yaw;
    model.root.scaling.setAll((body().hipM() ?? MAN_HIP_M) / MAN_HIP_M);
    model.turn(view.metres, view.steer, vehicle.kind === 'bicycle' ? view.turns : 0);
  });

  return {
    riding: () => ridden !== null,
    reach() {
      closest = reachNow();
      return closest?.dist ?? null;
    },
    mount() {
      const vehicle = closest?.vehicle;
      const walker = s.walker;
      const shape = vehicle && stands.shapes.get(vehicle.kind);
      // The body and its moves may still be on the way: G again then.
      if (!vehicle || !walker || !shape || ridden || !body().placeIn('mount', 0)) {
        body().preload();
        return;
      }
      const { x, z, yaw } = vehicle;
      if (s.economy && !s.economy.rent(vehicle.kind)) return;
      s.emotes?.stop();
      vehicle.ridden = true;
      ridden = {
        vehicle,
        model: createRideModel(s.scene, vehicle.kind, shape),
        state: { x, z, yaw, speed: 0, steer: 0 },
        phase: 'on',
        phaseS: 0,
        view: {
          kind: vehicle.kind,
          clip: ON[vehicle.kind][0],
          timeS: 0,
          metres: 0,
          steer: 0,
          turns: COAST_S,
        },
        inHole: false,
        rideS: 0,
      };
      walker.place(x, z, yaw);
      walker.mount(tick, true);
      s.snapToWalker();
      s.input.setLook(yaw, -0.15);
      s.playerCamera.borrow('third');
    },
    leave() {
      if (ridden?.phase !== 'ride') return;
      ridden.phase = 'off';
      ridden.phaseS = 0;
      ridden.state.speed = 0;
    },
    frame() {
      // Knocked down, moved by the map or gone indoors: the vehicle stays behind.
      if (ridden && (s.impacts.kind() || s.site || !s.walker?.riding() || !s.onFoot())) {
        const { x, z, yaw } = ridden.state;
        end({ x, z, yaw });
      }
      if (ridden) {
        const { view, state } = ridden;
        body().hold({ clip: view.clip, timeS: view.timeS });
        const turned = state.yaw - s.input.getLook().yaw;
        // The view comes round with the ride.
        const way = Math.atan2(Math.sin(turned), Math.cos(turned));
        if (s.playerCamera.shown !== 'orbit')
          s.input.setLook(s.input.getLook().yaw + way, s.input.getLook().pitch);
      }
      stands.frame();
    },
    prompt(hint) {
      if (!hint) return;
      let text: string | null = null;
      if (ridden) {
        const kmh = Math.round(Math.abs(ridden.state.speed) * 3.6);
        text = `${kmh} км/год · W — їхати · S — гальмо · A / D — кермо · Shift — швидше · G — злізти`;
      } else if (closest) {
        const { unlock, perMin } = RENTAL[closest.vehicle.kind];
        text = `G — взяти ${NAMES[closest.vehicle.kind]} · ${unlock} ₴ + ${perMin} ₴/хв`;
      }
      if (!text) return;
      hint.textContent = text;
      hint.style.display = '';
      s.touchControls.setCanEnter(true);
    },
    view: () => ridden?.view ?? null,
    waiting: stands.near,
    setShown: stands.setShown,
  };
}
