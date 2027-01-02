// Joins the lights of the evening to the pages of the town (render/city/night).
import { getHeightfieldState, heightfieldGroundAt } from '../render/city-heightfield';
import { GROUND_KIND } from '../render/city/ground-kinds';
import type { LitCar } from '../render/city/night/car-lights';
import { createNight, type Night } from '../render/city/night/night';
import { HOUR_LOOKS } from '../render/light/hour-look';
import { nearbyTraffic, vehicleLights } from './nearby-traffic';
import { drivenSize } from './driving';
import { pageCars } from './page-cars';
import type { PageCity } from './page-city';
import type { Session } from './session';

/** How well a kind of ground mirrors lamps, against a road. */
const MIRRORS: Readonly<Partial<Record<number, number>>> = {
  [GROUND_KIND.asphalt]: 1,
  [GROUND_KIND.paving]: 0.6,
};

export function addPageNight(s: Session, city: PageCity): Night | null {
  const { scene, params } = s;
  const field = getHeightfieldState(scene);
  const heights = field?.texture.getInternalTexture()?._hardwareTexture?.underlyingResource as
    WebGLTexture | undefined;
  // `?zpOff=lamps`: the evening without its lights, to measure what they cost.
  const off = new URLSearchParams(location.search).get('zpOff')?.split(',').includes('lamps');
  if (off || !field || !heights) return null;
  const own: LitCar = { x: 0, y: 0, z: 0, yaw: 0, length: 0, width: 0 };
  let body: Session['drivenCar'] = null;
  let library: Session['carLibrary'] = null;
  const night = createNight({
    scene,
    renderer: city.renderer,
    look: HOUR_LOOKS[params.time],
    heights,
    meta: field.meta,
    groundAt: (x, z) => heightfieldGroundAt(scene, x, z) ?? 0,
    roadAt: (x, z) => s.surfaceIndex.heightAt(x, z) ?? heightfieldGroundAt(scene, x, z) ?? 0,
    mirrorAt: (x, z) => MIRRORS[city.kindAt(x, z)] ?? 0,
    carHalos: !pageCars(s),
    player: () => {
      if (!s.driveActive || !s.drive) return null;
      if (body !== s.drivenCar || library !== s.carLibrary || !own.length) {
        library = s.carLibrary;
        body = s.drivenCar;
        Object.assign(own, drivenSize(s));
      }
      return Object.assign(own, s.drive.pose());
    },
    forEachCar: vehicleLights(nearbyTraffic(s)),
  });
  s.townLights = night.lights;
  city.onTile((id, tile) => night.lights.setTile(id, tile?.lamps ?? null));
  s.onDispose(() => night.dispose());
  return night;
}
