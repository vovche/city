import { electricNote } from '../audio/ev-hum';
import { engineHz, streetLayers, type StreetMix } from '../audio/street';
import { routeBusModel, SHAPES } from '../bus/seats';
import { CAR_SPECS } from '../drive/car-specs';
import { isElectric } from '../drive/handling';
import type { Session } from './session';

const HEAR_M = 85;
const UPDATE_S = 0.09;
const PASS_M = 25;
const BUS_IDLE_M = 12;
const MOTOR_HEIGHT_M = 0.83;
const MOTOR_FROM_CENTRE = 0.32;
const MOVING_MPS = 0.5;
const SOUND_MPS = 343;
const TELEPORT_MPS = 65;
const FULL_TRAFFIC_MPS = 12;

export function createStreetSound(s: Session) {
  const layers = streetLayers(s.audio);
  let wait = 0;
  const pass: StreetMix = { hz: 0, level: 0, hiss: 0, pan: 0 };
  return (dt: number) => {
    wait -= dt;
    if (wait > 0 || dt <= 0 || s.editor || s.heliActive || s.audio.muted || s.audio.volume === 0)
      return;
    wait = UPDATE_S;
    const camera = s.scene.activeCamera;
    if (!camera || !s.traffic) return;
    const eye = camera.globalPosition;
    const right = camera.getWorldMatrix().m;
    const shelter = s.site ? 0.16 : s.driveActive ? 0.53 : 1;
    const driver = s.driveActive ? s.drive?.pose() : null;
    const earX = driver ? -Math.sin(driver.yaw) * driver.speed : 0;
    const earZ = driver ? -Math.cos(driver.yaw) * driver.speed : 0;
    let traffic = 0,
      nearest = PASS_M;
    let closest: string | undefined;
    // All street vehicles share one passing voice. Select before decoding.
    // Riders have priority even when an outside camera is nearer another car.
    const hear = (
      x: number,
      y: number,
      z: number,
      vx: number,
      vz: number,
      length: number,
      model?: string,
      source: 'car' | 'bus' | 'cabin' = 'car',
    ) => {
      const dx = x - eye.x,
        dz = z - eye.z;
      const range = Math.max(1, Math.hypot(dx, dz, y - eye.y));
      if (range >= HEAR_M) return;
      const speed = Math.hypot(vx, vz);
      if (speed > TELEPORT_MPS) return;
      traffic += (1 - range / HEAR_M) * (0.25 + Math.min(speed / FULL_TRAFFIC_MPS, 1));
      const riding = source === 'cabin';
      const idle = speed < MOVING_MPS;
      const reach = idle ? BUS_IDLE_M : PASS_M;
      if (!riding && (range >= nearest || range >= reach || (idle && source === 'car'))) return;
      nearest = riding ? 0 : range;
      closest = model;
      const gain = riding ? 0.79 : shelter * (1 - range / reach) ** 2;
      const radial = riding ? 0 : (dx * (vx - earX) + dz * (vz - earZ)) / range;
      const mass = (model && CAR_SPECS[model]?.mass) || (length > 5 ? 2500 : 1300);
      const electric = isElectric(model);
      const note = electric ? electricNote(model, speed, 0.3) : undefined;
      pass.electric = note;
      pass.hz =
        ((note?.hz ?? engineHz(speed, mass, idle ? 0 : 0.3)) * SOUND_MPS) / (SOUND_MPS + radial);
      pass.level = (electric ? (note?.level ?? 0) : 0.064) * gain;
      pass.hiss = 0.23 * gain * Math.min(1, speed / FULL_TRAFFIC_MPS);
      pass.pan = riding ? 0 : Math.max(-1, Math.min(1, (dx * right[0]! + dz * right[2]!) / range));
    };
    s.traffic.forEachNearbyCar(eye.x, eye.z, HEAR_M, ({ from, to, wrecked, length, model }) => {
      if (!wrecked)
        hear(to.x, to.y, to.z, (to.x - from.x) / dt, (to.z - from.z) / dt, length, model);
    });
    const escort = s.custodyArea;
    if (escort)
      hear(
        escort.x,
        (s.surfaceIndex.heightAt(escort.x, escort.z) ?? eye.y) + MOTOR_HEIGHT_M,
        escort.z,
        escort.vx ?? 0,
        escort.vz ?? 0,
        escort.length,
        escort.model,
      );
    const van = s.postArea;
    if (van?.vx !== undefined && van.vz !== undefined)
      hear(
        van.x,
        (s.surfaceIndex.heightAt(van.x, van.z) ?? eye.y) + MOTOR_HEIGHT_M,
        van.z,
        van.vx,
        van.vz,
        van.length,
        'gazelle',
      );
    for (const car of s.law?.policeCars() ?? []) {
      hear(
        car.x,
        car.mesh.position.y,
        car.z,
        -Math.sin(car.yaw) * car.speed,
        -Math.cos(car.yaw) * car.speed,
        car.spec.length,
        car.spec.id,
      );
    }
    s.buses?.forEachEngine((bus, kind, speed, aboard) => {
      const length = SHAPES[kind].length;
      const dx = Math.sin(bus.yaw),
        dz = Math.cos(bus.yaw);
      // The diesel is behind the passenger saloon. Use the actual signed
      // route velocity for Doppler, including a reverse leg at the terminus.
      hear(
        bus.x + dx * length * MOTOR_FROM_CENTRE,
        bus.y + MOTOR_HEIGHT_M,
        bus.z + dz * length * MOTOR_FROM_CENTRE,
        -dx * speed,
        -dz * speed,
        length,
        routeBusModel(kind),
        aboard ? 'cabin' : 'bus',
      );
    });
    const altitude = eye.y - (s.surfaceIndex.heightAt(eye.x, eye.z) ?? eye.y);
    const level =
      shelter *
      Math.min(1, 25 / Math.max(1, altitude)) *
      ((s.params.time === 'night' ? 0.12 : 0.28) + Math.min(0.72, traffic / 6));
    layers.city({ hz: 880, level: 0.21 * level, hiss: 0.065 * level, pan: 0 });
    if (nearest < PASS_M) layers.passing(pass, closest);
  };
}
