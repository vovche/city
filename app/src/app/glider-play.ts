// The hang glider in the running game: it lies on its roof, is taken with the action key, flies,
// and goes home once the player has walked away from where they left it.
import { gliderOn, stepGlider, type GliderEnd, type GliderState } from '../drive/glider';
import { liftAt, thermalsNear } from '../drive/thermals';
import { createHangGlider, type HangGliderModel } from '../render/hang-glider';
import { createThermalColumns, type ThermalColumns } from '../render/thermal-columns';
import { boxFromPose } from '../drive/city-collision';
import { roofHeights } from '../drive/roof-walk';
import { findSafeLandingSpot } from '../drive/city-places';
import { HELI_HALF_LENGTH_M, HELI_HALF_WIDTH_M } from '../drive/helicopter-site';
import { SWIM_DEPTH_M } from '../drive/swim';
import type { Session } from './session';
import { hitsLan } from '../drive/strimka-lan';
import { START } from '../game/air-race';
import { AT_HOME, TOWN } from './town';

/** On the roof of the nine-storey block with a fire ladder by the helipad. */
export const GLIDER_HOME = { x: 845.4, z: 299.9, yaw: Math.PI / 2 } as const;
const IN_KAMIANETS = TOWN.id === 'kamianets';
/** In Kamianets it lies on the edge of the cliff from where the race begins. */
const HOME = IN_KAMIANETS ? START : GLIDER_HOME;
/** The pilot with the wing over them, and how far from the middle a bridge is felt, m. */
const TALL_M = 2.5;
const BRIDGE_REACH_M = 1;
const REACH_M = 6;
/** Farther than half the wing, so it does not lie over the pilot, m. */
const BESIDE_M = 5;
const ABANDON_M = 150;
/** Thermals shown this far around, m. */
const SHOWN_M = 1000;
/** In the race only its own column: the others would hide the rings. */
const SHOWN_RACING_M = 400;
const WALL_PROBE_M = 0.6;
/** Walls are felt at the height of the pilot's body, so the roof just left is no wall, m. */
const BODY_M = 1;

export interface GliderPlay {
  /** The glider in the player's hands or in the air; null while it lies. */
  flight(): Readonly<GliderState> | null;
  /** Time of this flight by the steps of the game, s: a slow phone does not hurry it. */
  clock(): number;
  /** Puts the player on the cliff of the race with the glider in hand; false while it is not there. */
  board(): boolean;
  frame(dt: number): void;
  /** True when the glider owns the action button. */
  prompt(hint: HTMLElement | null): boolean;
  /** The action key: takes the glider or puts it down; false when it is not concerned. */
  toggle(): boolean;
}

export function createGliderPlay(s: Session): GliderPlay {
  if (!AT_HOME && !IN_KAMIANETS)
    return {
      flight: () => null,
      clock: () => 0,
      board: () => false,
      frame() {},
      prompt: () => false,
      toggle: () => false,
    };
  let model: HangGliderModel | null = null;
  let columns: ThermalColumns | null = null;
  /** Where it lies; y is found once the town is there. */
  let parked: { x: number; y: number | null; z: number; yaw: number } = { ...HOME, y: null };
  let flight: GliderState | null = null;
  let end: GliderEnd = null;
  let clockS = 0;
  /** The last dry ground flown over: where one comes ashore after deep water. */
  let dry = { x: 0, z: 0 };
  s.onDispose(() => {
    model?.dispose();
    columns?.dispose();
  });

  const goHome = (): void => {
    parked = { ...HOME, y: null };
  };

  /** The height to ask the ground from: the bridges of Kamianets are flown under. */
  const level = (y: number): number | undefined => (IN_KAMIANETS ? y : undefined);

  const deep = (x: number, z: number): boolean => {
    const surface = s.water?.surfaceAt(x, z) ?? null;
    return surface !== null && surface - s.collision!.heightAt(x, z) > SWIM_DEPTH_M;
  };

  const heights = () => {
    const helicopter = s.helicopter!;
    const { x, z, yaw } = helicopter.pose();
    const box = boxFromPose(x, z, yaw, HELI_HALF_LENGTH_M, HELI_HALF_WIDTH_M);
    return roofHeights(helicopter.world, helicopter.pose(), box);
  };

  const near = (): boolean => {
    if (!s.walker || s.site || parked.y === null) return false;
    const at = s.walker.get();
    return (
      at.grounded &&
      Math.hypot(at.x - parked.x, at.z - parked.z) < REACH_M &&
      Math.abs(at.y - parked.y) < 1.5
    );
  };

  const take = (): void => {
    const { walker, helicopter } = s;
    if (!walker || !helicopter) return;
    const { world } = helicopter;
    const at = walker.get();
    const state = gliderOn(at.x, at.y, at.z, parked.yaw);
    flight = state;
    end = null;
    clockS = 0;
    const out = { x: 0, z: 0 };
    walker.mount((input, dt) => {
      clockS += dt;
      if (!deep(state.x, state.z)) dry = { x: state.x, z: state.z };
      if (!end)
        end = stepGlider(
          state,
          input,
          {
            floorAt: (x, z, limit) =>
              Math.max(
                walker.groundAt(x, z, level(limit)),
                world.roofAt(x, z, limit)?.top ?? -Infinity,
              ),
            liftAt: (x, y, z) => liftAt(x, y, z, world.groundAt),
            hills: IN_KAMIANETS,
            hit(x, z, y) {
              if (IN_KAMIANETS && hitsLan(x, z, y, y + TALL_M, BRIDGE_REACH_M))
                return { x: state.x, z: state.z };
              const push = world.push(x, z, WALL_PROBE_M, y + BODY_M);
              if (!push.hit) return null;
              out.x = push.x;
              out.z = push.z;
              return out;
            },
          },
          dt,
        );
      return { x: state.x, y: state.y, z: state.z, yaw: state.yaw };
    });
    s.input.setLook(state.yaw, s.input.getLook().pitch);
  };

  /** Puts the walker down where the flight stopped. */
  const finish = (result: NonNullable<GliderEnd>): void => {
    const { walker, helicopter, collision } = s;
    if (!flight || !walker || !helicopter || !collision) return;
    const { world } = helicopter;
    const { x, y, z, yaw } = flight;
    const roof = world.roofAt(x, z, y + 0.4);
    const onRoof = roof !== null && roof.top > walker.groundAt(x, z, level(y)) + 0.5;
    // In the race the spare parachute opens, and the next try begins whole.
    const saved = s.race?.active() === true && result.kind === 'crash';
    if ((result.kind === 'crash' && !saved) || onRoof) {
      walker.placeAloft(x, y, z, yaw, heights());
      parked = { x, y, z, yaw };
    } else if (deep(x, z)) {
      const spot = findSafeLandingSpot(dry.x, dry.z, collision);
      walker.place(spot.x, spot.z, yaw, level(y));
      goHome();
    } else {
      walker.place(x, z, yaw, level(y));
      // Laid down beside the pilot, not through them.
      const px = x + Math.cos(yaw) * BESIDE_M;
      const pz = z - Math.sin(yaw) * BESIDE_M;
      parked = world.roofAt(px, pz)
        ? { x, y: walker.groundAt(x, z, level(y)), z, yaw }
        : { x: px, y: walker.groundAt(px, pz, level(y)), z: pz, yaw };
    }
    flight = null;
    s.snapToWalker();
    s.race?.landed({ crash: result.kind === 'crash', wet: !onRoof && deep(x, z) });
    s.vitals?.impact(saved || (result.kind === 'landed' && deep(x, z)) ? 0 : result.drop);
  };

  return {
    flight: () => flight,
    clock: () => clockS,
    board() {
      const { walker } = s;
      const { x, z, yaw } = HOME;
      if (!IN_KAMIANETS || !walker || !s.helicopter || !s.collision) return false;
      walker.place(x, z, yaw);
      parked = { x, y: walker.get().y, z, yaw };
      s.snapToWalker();
      take();
      s.refreshStreaming();
      return true;
    },
    frame(dt) {
      const world = s.helicopter?.world;
      if (!world || !s.walker) return;
      model ??= createHangGlider(s.scene);
      // Travel or a knockdown took the walker off it.
      if (flight && !s.walker.riding()) {
        flight = null;
        goHome();
      }
      if (flight && end) finish(end);
      parked.y ??= IN_KAMIANETS
        ? s.walker.groundAt(parked.x, parked.z)
        : (world.roofAt(parked.x, parked.z)?.top ?? null);
      if (flight) {
        const pitch = flight.flying ? (flight.speed - 11.5) * -0.025 : 0;
        model.show(flight.x, flight.y, flight.z, flight.yaw, flight.bank, pitch);
        columns ??= createThermalColumns(s.scene);
        columns.show(
          thermalsNear(flight.x, flight.z, s.race?.active() ? SHOWN_RACING_M : SHOWN_M),
          world.groundAt,
          dt,
        );
        const metres = flight.y - s.walker.groundAt(flight.x, flight.z, level(flight.y));
        s.gliding = { kmh: flight.speed * 3.6, metres };
      } else {
        s.gliding = null;
        columns?.hide();
        if (parked.y !== null) model.show(parked.x, parked.y - 0.9, parked.z, parked.yaw, 0.18, 0);
        const at = s.walker.get();
        if (Math.hypot(at.x - parked.x, at.z - parked.z) > ABANDON_M) goHome();
      }
    },
    prompt(hint) {
      if (!hint) return false;
      let text: string | null = null;
      if (flight)
        text = flight.flying
          ? 'W — пікірувати · S — гальмувати й сідати · A / D — поворот · жовті стовпи піднімають'
          : `W — розбіг ${IN_KAMIANETS ? 'до краю скелі' : 'до краю даху'} · A / D — поворот · G — покласти`;
      else if (near()) text = 'G — взяти дельтаплан';
      if (!text) return false;
      if (hint.textContent !== text) hint.textContent = text;
      hint.style.display = '';
      s.touchControls.setCanEnter(true);
      return true;
    },
    toggle() {
      if (flight) {
        if (flight.flying || !s.walker) return true;
        const { x, y, z, yaw } = flight;
        flight = null;
        parked = { x, y, z, yaw };
        if (s.helicopter!.world.roofAt(x, z, y + 0.4)) s.walker.placeAloft(x, y, z, yaw, heights());
        else s.walker.place(x, z, yaw, level(y));
        s.snapToWalker();
        return true;
      }
      if (!near()) return false;
      take();
      return true;
    },
  };
}
