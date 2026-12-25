// Joins the lights of the evening to the pages of the town (render/city/night).
import { getHeightfieldState, heightfieldGroundAt } from '../render/city-heightfield';
import { GROUND_KIND } from '../render/city/ground-kinds';
import type { LitCar } from '../render/city/night/car-lights';
import { createNight, type Night } from '../render/city/night/night';
import { HOUR_LOOKS } from '../render/light/hour-look';
import { pageCars } from './page-cars';
import type { PageCity } from './page-city';
import type { Session } from './session';

/** The player's car: only its lamps matter here, m. */
const PLAYER_SIZE = { length: 4.3, width: 1.75 } as const;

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
  const own: LitCar = { x: 0, y: 0, z: 0, yaw: 0, ...PLAYER_SIZE };
  const other: LitCar = { x: 0, y: 0, z: 0, yaw: 0, length: 0, width: 0 };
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
    player: () => (s.driveActive && s.drive ? Object.assign(own, s.drive.pose()) : null),
    forEachCar: (x, z, radius, visit) =>
      s.traffic?.forEachNearbyCar(x, z, radius, ({ to, length, width, wrecked }) => {
        if (!wrecked) visit(Object.assign(other, to, { length, width }));
      }),
  });
  city.onTile((id, tile) => night.lights.setTile(id, tile?.lamps ?? null));
  s.onDispose(() => night.dispose());
  return night;
}
