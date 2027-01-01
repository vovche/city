// Gives the destruction the parts of the session it works with: cars, tiles, trees, crossings.
import { createDestruction, type Destruction } from '../destruction/destruction';
import type { ShovedCar } from '../destruction/shoved-cars';
import { hasPageLight } from '../render/light/page-light-state';
import { setLampDown } from '../render/lamps/lamp-sites';
import { OVERHEAD_M } from '../traffic/bridge-height';
import type { Session } from './session';

/** Daylight on chips, dust and tyre smoke, which no lamp lights. */
const EFFECT_LIGHT = { day: 1, dusk: 0.6, night: 0.35 } as const;

/** On pages the light plugin lights them, so they keep the colours of the day. */
export const effectLight = (s: Session): number =>
  hasPageLight(s.scene) ? 1 : EFFECT_LIGHT[s.params.time];

/** Draws a shoved car where it is now; the collision has moved with it already. */
function drawShoved(s: Session, { source, id, x, z, yaw, damage, dent }: ShovedCar): void {
  if (source === 'parked') {
    s.parkedCars?.shove(id, { x, z, yaw }, damage, dent);
    return;
  }
  const car = s.fleet?.list().find(known => known.id === id);
  if (!car) return;
  const y = s.surfaceIndex.heightAt(x, z, car.y + OVERHEAD_M) ?? car.y;
  Object.assign(car, { x, y, z, yaw });
  s.fleet!.setPose(car.mesh, x, y, z, yaw);
  s.fleet!.setDamage(car.mesh, damage, dent.x, dent.z);
}

export function createCrashes(s: Session): Destruction {
  const level = (): number =>
    (s.driveActive ? s.drive?.pose().y : s.current?.y) ?? Number.POSITIVE_INFINITY;
  return createDestruction({
    breaks: s.friends?.breaks,
    scene: s.scene,
    quality: s.quality.get(),
    light: effectLight(s),
    audio: s.audio,
    collision: s.collision!,
    traffic: () => s.traffic,
    world: () => s.world,
    railings: () => s.railings,
    town: s.breakables ?? undefined,
    treesInBox: (minX, minZ, maxX, maxZ) => s.zp.treesInBox(minX, minZ, maxX, maxZ),
    surfaceAt: (x, z) => s.surfaceIndex.heightAt(x, z, level() + OVERHEAD_M),
    level,
    atCrossing(x, z, reach) {
      let found = false;
      s.crossings?.obstacles.forEachArm(x - reach, z - reach, x + reach, z + reach, () => {
        found = true;
      });
      return found;
    },
    drawShoved: car => drawShoved(s, car),
    damageOfCar(id) {
      const car = s.fleet?.list().find(known => known.id === id);
      return car ? s.fleet!.getDamage(car.mesh) : null;
    },
    lampDown: (key, heads) => setLampDown(s.scene, key, heads),
    dent: (mesh, amount, x, z) => s.fleet?.setDamage(mesh, amount, x, z),
    onRam: () => s.law?.offence('ramCar'),
    onSmash: () => s.law?.offence('smash'),
    jolt: (trauma, kickRad) => s.drive?.jolt(trauma, kickRad),
  });
}
