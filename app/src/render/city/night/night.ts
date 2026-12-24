// The evening and the night of the town: light of lamps and cars on everything, halos, and the glow
// of the town in the haze.
import type { Scene } from '@babylonjs/core/scene';
import type { HeightfieldMeta } from '../../city-heightfield';
import { fallenLights, setLightsCars } from '../../lamps/lamp-sites';
import { FRAME } from '../../light/frame-block';
import { createLampMap, LAMP_MAP_PIXELS } from '../../light/lamp-map';
import type { CityRenderer } from '../city-renderer';
import { createCarLights, type LitCar } from './car-lights';
import { createGlowLayer } from './glow-layer';
import { LIGHT_KIND, type LightSite } from './light-sites';
import { createStreetStreaks } from './street-streaks';
import { createTownLights, lightDiscs, lightHalos, type TownLights } from './town-lights';

/** Light of the lamps against the light around them. */
export const LAMP_LEVEL = { dusk: 0.6, night: 1 } as const;
/** Light of the player's headlights. */
const BEAM_LEVEL = { dusk: 0.65, night: 1 } as const;
/** The map sits ahead of the viewer: this far on the ground, more from the air, at most, m. */
const AHEAD = { m: 60, perHeight: 0.8, most: 420 } as const;
/** Cars farther than this have no halos, m. */
const CARS_M = 420;
/** Lamps within this distance light the haze; so many make a town, m. */
const HAZE = { reach: 900, lamps: 90, perSecond: 0.7, frames: 20 } as const;
/** Streaks follow the eye in every so many frames. */
const STREAK_FRAMES = 3;
/** Light of the town in the air just over the roofs. */
const TOWN_HAZE = { dusk: [0.02, 0.012, 0.004], night: [0.036, 0.021, 0.007] } as const;

export interface NightOptions {
  scene: Scene;
  renderer: CityRenderer;
  time: keyof typeof LAMP_LEVEL;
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
  readonly lights: Pick<TownLights, 'setTile'>;
  dispose(): void;
}

export function createNight(options: NightOptions): Night {
  const { scene, renderer, time, groundAt } = options;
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
  const map = raw(() => createLampMap(gl, side, options.heights, options.meta));
  renderer.setMap('uLampMap', map.texture);
  const clearHorizon = values.slice(FRAME.horizon, FRAME.horizon + 3);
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
    for (let k = 0; k < 3; k++)
      values[FRAME.horizon + k] = clearHorizon[k]! + TOWN_HAZE[time][k]! * haze;
  }

  function aimBeam(car: LitCar | null, seconds: number): void {
    values[FRAME.beamAt + 3] = car ? BEAM_LEVEL[time] : 0;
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
    if (!camera || !linked) return;
    const now = performance.now();
    const seconds = Math.min((now - last) / 1000, 0.2);
    last = now;
    const { x, y, z } = camera.globalPosition;
    const height = Math.max(y - groundAt(x, z), 0);
    const view = camera.getViewMatrix().m;
    // The third column of the turn looks backwards.
    const flat = Math.hypot(view[2]!, view[10]!) || 1;
    const lookX = -view[2]! / flat;
    const lookZ = -view[10]! / flat;
    const ahead = Math.min(AHEAD.m + height * AHEAD.perHeight, AHEAD.most);
    const player = options.player();
    cars.begin({ x, z });
    options.forEachCar(x, z, CARS_M, car => cars.add(car, true));
    if (player) cars.add(player, false);
    frame++;
    raw(() => {
      readTown();
      const moved = map.update(x + lookX * ahead, z + lookZ * ahead);
      if (moved || frame % 2) map.drawBeams(cars.beams, cars.beamCount);
      if (options.carHalos) glow.setMoving(cars.halos, cars.haloCount);
      if (frame % STREAK_FRAMES === 0)
        streaks?.update({ x, y, z }, [lookX, lookZ], cars, LAMP_LEVEL[time]);
    });
    values.set(map.place, FRAME.lamps);
    values[FRAME.lamps + 3] = LAMP_LEVEL[time];
    values[FRAME.beamTo + 3] = LAMP_LEVEL[time];
    aimBeam(player, seconds);
    if (frame % HAZE.frames === 0) countLamps(x, z);
    lightHaze(height, seconds);
  };
  const observer = scene.onBeforeRenderObservable.add(update);

  return {
    lights: town,
    dispose() {
      scene.onBeforeRenderObservable.remove(observer);
      streaks?.dispose();
      glow.dispose();
      map.dispose();
    },
  };
}
