// The evening and the night of the town: light of lamps and cars on everything, halos, and the glow
// of the town in the haze.
import type { Scene } from '@babylonjs/core/scene';
import type { HeightfieldMeta } from '../../city-heightfield';
import { OVERCAST_BEAM, type HourLook } from '../../light/hour-look';
import { fallenLights, setLightsCars } from '../../lamps/lamp-sites';
import { FRAME } from '../../light/frame-block';
import { createLampMap, LAMP_MAP_PIXELS } from '../../light/lamp-map';
import type { CityRenderer } from '../city-renderer';
import { createCarLights, type LitCar } from './car-lights';
import { createGlowLayer } from './glow-layer';
import { LIGHT_KIND, type LightSite } from './light-sites';
import { STREAK_REACH_M } from './streaks';
import { createStreetStreaks } from './street-streaks';
import { createTownLights, lightDiscs, lightHalos, type TownLights } from './town-lights';

/** The map sits ahead of the viewer: this far on the ground, more from the air, at most, m. */
const AHEAD = { m: 60, perHeight: 0.8, most: 420 } as const;
/** Cars farther than this have no halos, m. */
const CARS_M = 420;
/** Lamps within this distance light the haze; so many make a town, m. */
const HAZE = { reach: 900, lamps: 90, perSecond: 0.7, frames: 20 } as const;
/** Streaks follow the eye in every so many frames. */
const STREAK_FRAMES = 3;
export type NightLook = Pick<HourLook, 'lamp' | 'beam' | 'townHaze'>;

export interface NightOptions {
  scene: Scene;
  renderer: CityRenderer;
  /** The hour it starts with. In overcast daylight only the cars light up. */
  look: NightLook;
  heights: WebGLTexture;
  meta: HeightfieldMeta;
  groundAt(x: number, z: number): number;
  /** Height of the road, m, and whether a place mirrors like asphalt, 0..1. */
  roadAt(x: number, z: number): number;
  mirrorAt(x: number, z: number): number;
  /** The car the player drives, or null. */
  player(): LitCar | null;
  /** Halos of cars belong to whoever knows where their lamps sit; without that they are drawn here. */
  carHalos: boolean;
  /** Cars that drive around a place. */
  forEachCar(x: number, z: number, radius: number, visit: (car: Readonly<LitCar>) => void): void;
}

export interface Night {
  readonly lights: Pick<TownLights, 'setTile' | 'drop'>;
  setLook(look: NightLook): void;
  dispose(): void;
}

export function createNight(options: NightOptions): Night {
  const { scene, renderer, groundAt } = options;
  let level = options.look;
  const { context } = renderer;
  const { gl, raw } = context;
  const { values } = context.frame;
  setLightsCars(scene);
  const town = createTownLights();
  const fallen = fallenLights(scene);
  const cars = createCarLights();
  const glow = createGlowLayer(scene, context);
  const streaks = context.lean
    ? null
    : createStreetStreaks(scene, context, {
        heightAt: options.roadAt,
        mirrorAt: options.mirrorAt,
      });
  const side = context.lean ? LAMP_MAP_PIXELS.lean : LAMP_MAP_PIXELS.full;
  const map = raw(() =>
    createLampMap(gl, side, options.heights, options.meta, texture =>
      renderer.setMap('uLampMap', texture),
    ),
  );
  let sites: LightSite[] = [];
  let seen = -1;
  let haze = 0;
  let lampsAround = 0;
  let slope = 0;
  let frame = 0;
  let linked = false;
  let last = performance.now();

  function readTown(): void {
    const now = town.revision + fallen.revision;
    if (now === seen) return;
    seen = now;
    sites = town.list(fallen.hides);
    map.setLights(lightDiscs(sites));
    glow.setStill(lightHalos(sites));
    streaks?.setSites(sites);
  }

  function countLamps(x: number, z: number): void {
    lampsAround = 0;
    for (const site of sites)
      if (site.kind === LIGHT_KIND.lamp && Math.hypot(site.x - x, site.z - z) < HAZE.reach)
        lampsAround++;
  }

  function lightHaze(height: number, seconds: number): void {
    const wanted = Math.min(lampsAround / HAZE.lamps, 1) / (1 + Math.max(height - 60, 0) / 300);
    haze += (wanted - haze) * Math.min(seconds * HAZE.perSecond, 1);
    const [r, g, b] = level.townHaze;
    renderer.setTownHaze([r * haze, g * haze, b * haze]);
  }

  function aimBeam(car: LitCar | null, seconds: number, power: number): void {
    values[FRAME.beamAt + 3] = car ? power : 0;
    if (!car) return;
    const fx = -Math.sin(car.yaw);
    const fz = -Math.cos(car.yaw);
    const x = car.x + fx * car.length * 0.48;
    const z = car.z + fz * car.length * 0.48;
    const ahead = (groundAt(x + fx * 14, z + fz * 14) - groundAt(x, z)) / 14;
    slope += (ahead - slope) * Math.min(seconds * 5, 1);
    values[FRAME.beamAt] = x;
    values[FRAME.beamAt + 1] = car.y;
    values[FRAME.beamAt + 2] = z;
    values[FRAME.beamTo] = fx;
    values[FRAME.beamTo + 1] = fz;
    values[FRAME.beamTo + 2] = slope;
  }

  const update = (): void => {
    const camera = scene.activeCamera;
    linked ||= raw(() => [map.ready(), glow.ready(), streaks?.ready() ?? true].every(Boolean));
    const lit = level.lamp > 0;
    const dipped = OVERCAST_BEAM * values[FRAME.bounce + 3]!;
    glow.setOn(lit);
    if (!lit) {
      // Daylight never needs a lamp atlas, even in fog and rain.
      values[FRAME.lamps + 3] = values[FRAME.beamAt + 3] = values[FRAME.beamTo + 3] = 0;
      if (haze) renderer.setTownHaze([0, 0, 0]);
      haze = 0;
      if (dipped === 0) {
        streaks?.off();
        return;
      }
    }
    if (!camera || !linked) return;
    const now = performance.now();
    const seconds = Math.min((now - last) / 1000, 0.2);
    last = now;
    const { x, y, z } = camera.globalPosition;
    const player = options.player();
    aimBeam(player, seconds, Math.max(level.beam, dipped));
    frame++;
    // Use the existing ribbons only on wet roads, and keep the daytime
    // search inside the distance where a car can contribute a streak.
    if (!lit) {
      if (!streaks || values[FRAME.halo + 3]! < 0.35) {
        streaks?.off();
        return;
      }
      if (frame % STREAK_FRAMES) return;
      cars.begin({ x, z });
      if (player) cars.add(player, false);
      options.forEachCar(x, z, STREAK_REACH_M / 2, car => cars.add(car, false));
      raw(() => streaks.update({ x, y, z }, [0, 0], cars, 0, dipped));
      return;
    }
    const height = Math.max(y - groundAt(x, z), 0);
    const view = camera.getViewMatrix().m;
    // The third column of the turn looks backwards.
    const flat = Math.hypot(view[2]!, view[10]!) || 1;
    const lookX = -view[2]! / flat;
    const lookZ = -view[10]! / flat;
    const ahead = Math.min(AHEAD.m + height * AHEAD.perHeight, AHEAD.most);
    cars.begin({ x, z });
    if (player) cars.add(player, false);
    options.forEachCar(x, z, CARS_M, car => cars.add(car, true));
    raw(() => {
      readTown();
      const moved = map.update(x + lookX * ahead, z + lookZ * ahead);
      if (moved || frame % 2) map.drawBeams(cars.beams, cars.beamCount);
      if (options.carHalos) glow.setMoving(cars.halos, cars.haloCount);
      if (frame % STREAK_FRAMES === 0)
        streaks?.update({ x, y, z }, [lookX, lookZ], cars, level.lamp);
    });
    values.set(map.place, FRAME.lamps);
    values[FRAME.lamps + 3] = level.lamp;
    values[FRAME.beamTo + 3] = level.lamp;
    if (frame % HAZE.frames === 0) countLamps(x, z);
    lightHaze(height, seconds);
  };
  const observer = scene.onBeforeRenderObservable.add(update);

  return {
    lights: town,
    setLook(look) {
      // Lamps that come on count at once, not after the next round.
      if (level.lamp === 0 && look.lamp > 0) frame = HAZE.frames - 1;
      level = look;
    },
    dispose() {
      scene.onBeforeRenderObservable.remove(observer);
      streaks?.dispose();
      glow.dispose();
      map.dispose();
    },
  };
}
