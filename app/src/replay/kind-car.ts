import { CYBERTRUCK_MODEL } from '../drive/water-rules';
// Cars: the driven one, traffic, the ones the player has left, police cars.
import type { Session } from '../app/session';
import { drivenPose } from '../app/driving';
import { effectLight } from '../app/crashes';
import { createDriftEffects, type DriftEffects } from '../drive/drift-effects';
import { frontWheelAngle } from '../drive/hero/hero-car';
import { createPoliceCar, type PoliceCar } from '../police/police-car-mesh';
import type { CarKind } from '../traffic/car-model';
import { angle, metres, NEAR_M, POSE, ratio, type ActorKind, type Puppet } from './kinds';

const POLICE = 'police';
const AMBULANCE = 'ambulance';

const infoOf = (kind: CarKind, paint: number, model?: string): string =>
  `${kind}|${paint}|${model ?? ''}`;

export const carKind: ActorKind = {
  kind: 'car',
  channels: [
    ...POSE,
    angle('wheels'),
    ratio('slide'),
    metres('travel'),
    angle('slip'),
    ratio('damage'),
  ],
  capture(s, around, add) {
    const near = (x: number, z: number): boolean => Math.hypot(x - around.x, z - around.z) < NEAR_M;
    const still = (
      key: string,
      info: string,
      x: number,
      y: number,
      z: number,
      yaw: number,
      damage = 0,
    ) => add(key, info, [x, y, z, yaw, 0, 0, 0, 0, damage]);
    const { drive, drivenCar, fleet } = s;
    if (s.driveActive && drive && drivenCar) {
      const { x, y, z, yaw } = drivenPose(drive);
      const motion = drive.motion();
      add('me/car', infoOf(drivenCar.kind, drivenCar.paint, drivenCar.model), [
        x,
        y,
        z,
        yaw,
        frontWheelAngle(motion),
        motion.slide,
        motion.travel,
        motion.slipAngle,
        fleet?.getDamage(drivenCar.mesh)?.amount ?? 0,
      ]);
    }
    for (const car of s.traffic?.snapshot() ?? []) {
      if (!car.active || !near(car.x, car.z)) continue;
      still(
        `t${car.index}`,
        infoOf(car.kind, car.paint, car.model),
        car.x,
        car.y,
        car.z,
        car.yaw,
        car.damage,
      );
    }
    for (const car of fleet?.list() ?? []) {
      if (near(car.x, car.z))
        still(`f${car.id}`, infoOf(car.kind, car.paint, car.model), car.x, car.y, car.z, car.yaw);
    }
    (s.law?.policeCars() ?? []).forEach((car, i) => {
      if (near(car.x, car.z)) still(`p${i}`, POLICE, car.x, car.mesh.position.y, car.z, car.yaw);
    });
    const van = s.rescue?.van()?.mesh;
    if (van && near(van.position.x, van.position.z)) {
      const { x, y, z } = van.position;
      still('van', AMBULANCE, x, y, z, van.rotation.y);
    }
  },
  hideLive(s: Session) {
    const meshes = [
      ...(s.driveActive && s.drivenCar ? [s.drivenCar.mesh] : []),
      ...(s.fleet?.list().map(car => car.mesh) ?? []),
      ...(s.law?.policeCars().map(car => car.mesh) ?? []),
    ]
      .concat(s.rescue?.van()?.mesh ?? [])
      .filter(mesh => mesh.isEnabled(false));
    for (const mesh of meshes) mesh.setEnabled(false);
    s.traffic?.hide();
    return () => {
      for (const mesh of meshes) if (!mesh.isDisposed()) mesh.setEnabled(true);
    };
  },
  async createStage(s) {
    let drift: DriftEffects | null = null;
    let flash = 0;
    const police: PoliceCar[] = [];
    return {
      puppet(info): Puppet | null {
        const fleet = s.fleet;
        if (!fleet) return null;
        if (info === POLICE || info === AMBULANCE) {
          const style = info === AMBULANCE ? 'ambulance' : 'police';
          const car = createPoliceCar(s.scene, fleet, s.carLibrary?.specs ?? [], style);
          if (!car) return null;
          police.push(car);
          return {
            apply(v) {
              fleet.setPose(car.mesh, v.x!, v.y!, v.z!, v.yaw!);
              car.flash(flash);
            },
            dispose: () => car.dispose(),
          };
        }
        const [kind, paint, model] = info.split('|') as [CarKind, string, string];
        // A model that a later release has dropped gives way to the game's own car.
        const known =
          !model ||
          model === CYBERTRUCK_MODEL ||
          s.carLibrary?.specs.some(spec => spec.id === model);
        const mesh = fleet.createMesh(kind, Number(paint), known && model ? model : undefined);
        let damaged = 0;
        return {
          apply(v, dt) {
            fleet.setPose(mesh, v.x!, v.y!, v.z!, v.yaw!, v.wheels);
            const damage = v.damage ?? 0;
            if (damage !== damaged) {
              damaged = damage;
              fleet.setDamage(mesh, damage, 0, -1);
            }
            if (!v.travel && !v.slide) return;
            drift ??= createDriftEffects(s.scene, {
              audio: s.audio,
              roadAt: (x, z) => s.surfaceIndex.heightAt(x, z),
              puffs: 16,
              light: effectLight(s),
            });
            const motion = {
              travel: v.travel ?? 0,
              slipAngle: v.slip ?? 0,
              slide: v.slide ?? 0,
              steer: 0,
            };
            drift.update(dt, { x: v.x!, y: v.y!, z: v.z!, yaw: v.yaw! }, motion);
          },
          dispose: () => mesh.dispose(),
        };
      },
      frame(dt) {
        flash += dt;
      },
      dispose() {
        drift?.dispose();
      },
    };
  },
};
