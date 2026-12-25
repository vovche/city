// An ambulance for whoever lies beaten: it comes by road with siren and lamps, two medics walk up,
// help, carry the person to the van and drive away. The stages are in rescue/ambulance.ts.
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { tone, type Voice } from '../audio/synth';
import { createPoliceCar, type PoliceCar } from '../police/police-car-mesh';
import { lanePose, lengthOf, routeBetween, type Point, type RoadRow } from '../police/route';
import type { Officer } from '../render/pedestrian-officers';
import { newCall, stepCall, type Call } from '../rescue/ambulance';
import { createComicBurst } from '../ui/comic-burst';
import type { Session } from './session';
import { wetAt } from './wet';

/** The van starts about this far away by road, m. */
const FROM_M = 120;
const DRIVE_MPS = 14;
const BRAKE_MPS2 = 5;
const WALK_MPS = 1.9;
const DOOR_M = 1.6;
const STRETCHER_UP_M = 0.55;
const HEARD_M = 160;
const SIREN_EVERY_S = 1;
/** Nobody waits for an ambulance this long, s. */
const GIVE_UP_S = 90;

const wail = (voice: Voice): void => {
  tone(voice, { type: 'triangle', fromHz: 620, toHz: 630, seconds: 0.45, gain: 0.5 });
  tone(voice, { type: 'triangle', fromHz: 830, toHz: 840, seconds: 0.45, gain: 0.5, at: 0.5 });
};

export interface Rescue {
  update(dt: number): void;
  /** The ambulance on the road, for the replays. */
  van(): PoliceCar | null;
  /** For tests: the stage of the call now, or null. */
  stage(): string | null;
}

interface Job {
  call: Call;
  id: number;
  way: Point[];
  driven: number;
  speed: number;
  van: PoliceCar | null;
  medics: Officer[];
  stretcher: Mesh | null;
}

export function createRescue(s: Session): Rescue {
  let job: Job | null = null;
  let timeS = 0;
  let sirenS = 0;
  const waiting = new Map<number, number>();
  const burst = createComicBurst();
  const wet = wetAt(s);

  const ground = (at: Point): number =>
    s.surfaceIndex.heightAt(at.x, at.z) ?? s.collision?.walkHeight(at.x, at.z) ?? 0;

  const wayTo = (to: Point): Point[] => {
    const roads = (s.surface?.roads ?? []) as unknown as RoadRow[];
    let best: Point[] = [];
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ] as const) {
      const way = routeBetween(roads, { x: to.x + dx * FROM_M, z: to.z + dz * FROM_M }, to);
      const length = way ? lengthOf(way) : 0;
      if (way && length > 30 && length < FROM_M * 3) return way;
      if (way && way.length > 1 && best.length === 0) best = way;
    }
    return best;
  };

  const showVan = (current: Job): { x: number; z: number; yaw: number } => {
    const pose = lanePose(current.way, current.driven);
    current.van ??=
      s.fleet && createPoliceCar(s.scene, s.fleet, s.carLibrary?.specs ?? [], 'ambulance');
    if (current.van) s.fleet!.setPose(current.van.mesh, pose.x, ground(pose), pose.z, pose.yaw);
    return pose;
  };
  const vanDoor = (current: Job): Point => {
    const pose = lanePose(current.way, current.driven);
    return {
      x: pose.x + Math.cos(pose.yaw) * DOOR_M,
      z: pose.z - Math.sin(pose.yaw) * DOOR_M,
    };
  };

  const clear = (current: Job): void => {
    for (const medic of current.medics) medic.remove();
    current.medics = [];
    current.stretcher?.dispose();
    current.stretcher = null;
  };
  const end = (): void => {
    if (!job) return;
    clear(job);
    job.van?.dispose();
    s.pedestrians?.take(job.id);
    job = null;
  };
  s.onDispose(() => {
    end();
    burst.dispose();
  });

  const siren = (dt: number, at: Point): void => {
    if ((sirenS -= dt) > 0) return;
    sirenS = SIREN_EVERY_S;
    const ear = s.scene.activeCamera?.globalPosition;
    const gain = ear ? 0.5 * (1 - Math.hypot(ear.x - at.x, ear.z - at.z) / HEARD_M) : 0;
    if (gain > 0) s.audio.play({ sound: 'ambulance', gain }, wail);
  };

  /** Takes the next of the lying people; forgets those nobody can reach. */
  const next = (dt: number): void => {
    for (const person of s.pedestrians?.casualties() ?? []) {
      const lay = (waiting.get(person.id) ?? 0) + dt;
      waiting.set(person.id, lay);
      // Nobody wades in after somebody lying in the water.
      if (lay > GIVE_UP_S || wet(person.x, person.z)) {
        s.pedestrians!.take(person.id);
        continue;
      }
      if (job || !s.collision || !s.surface) continue;
      const way = wayTo(person);
      if (way.length < 2) continue;
      job = {
        call: newCall(),
        id: person.id,
        way,
        driven: 0,
        speed: 0,
        van: null,
        medics: [],
        stretcher: null,
      };
      burst.show(
        '📞 Швидка! Сюди!',
        s.canvas.clientWidth / 2,
        s.canvas.clientHeight * 0.25,
        'ouch',
      );
    }
  };

  /** One step of the scene of the current stage; true when its action is over. */
  const act = (current: Job, patient: { x: number; z: number }, dt: number): boolean => {
    const { stage } = current.call;
    const length = lengthOf(current.way);
    if (stage === 'wait') return false;
    if (stage === 'arrive') {
      const top = Math.sqrt(2 * BRAKE_MPS2 * Math.max(0, length - current.driven)) + 0.5;
      current.speed = Math.min(DRIVE_MPS, top, current.speed + BRAKE_MPS2 * dt);
      current.driven = Math.min(length, current.driven + current.speed * dt);
      siren(dt, showVan(current));
      return current.driven >= length;
    }
    showVan(current);
    if (stage === 'walk') {
      let there = true;
      current.medics.forEach((medic, i) => {
        const side = i === 0 ? -0.7 : 0.7;
        const far = Math.hypot(patient.x + side - medic.x, patient.z - medic.z);
        if (far > 0.4) {
          medic.walkTo(patient.x + side, patient.z, WALK_MPS, dt);
          there = false;
        } else medic.stand(patient.x, patient.z, dt);
      });
      return there;
    }
    if (stage === 'treat') {
      for (const medic of current.medics) {
        medic.stand(patient.x, patient.z, dt);
        medic.act('squat', Math.min(1.2, current.call.timeS));
      }
      return false;
    }
    if (stage === 'carry') {
      const door = vanDoor(current);
      const far = Math.hypot(door.x - patient.x, door.z - patient.z);
      const step = Math.min(far, WALK_MPS * 0.8 * dt);
      const ux = far > 0 ? (door.x - patient.x) / far : 0;
      const uz = far > 0 ? (door.z - patient.z) / far : 0;
      const at = { x: patient.x + ux * step, z: patient.z + uz * step };
      const y = ground(at) + STRETCHER_UP_M;
      const yaw = Math.atan2(-ux, -uz);
      s.pedestrians?.carry(current.id, at.x, y, at.z, ux, uz);
      current.stretcher?.position.set(at.x, y - 0.08, at.z);
      if (current.stretcher) current.stretcher.rotation.y = yaw;
      current.medics.forEach((medic, i) => {
        const end = i === 0 ? -1.2 : 1.2;
        medic.place(at.x + ux * end, at.z + uz * end, yaw);
      });
      return far < 0.3;
    }
    // leave
    current.speed = Math.min(DRIVE_MPS, current.speed + BRAKE_MPS2 * dt);
    current.driven = Math.max(0, current.driven - current.speed * dt);
    siren(dt, showVan(current));
    return current.driven <= 0;
  };

  const enter = (current: Job): void => {
    const { stage } = current.call;
    if (stage === 'walk') {
      const door = vanDoor(current);
      for (const i of [0, 1]) {
        const medic = s.pedestrians?.addOfficer(9100 + i, door.x + i, door.z, 'medic');
        if (!medic) continue;
        medic.place(door.x + i * 0.8, door.z, 0);
        current.medics.push(medic);
      }
    } else if (stage === 'carry') {
      for (const medic of current.medics) medic.act(null, 0);
      current.stretcher = CreateBox(
        'rescue/stretcher',
        { width: 0.6, height: 0.08, depth: 1.9 },
        s.scene,
      );
    } else if (stage === 'leave') {
      clear(current);
      s.pedestrians?.take(current.id);
      current.speed = 0;
    }
  };

  return {
    stage: () => job?.call.stage ?? null,
    van: () => job?.van ?? null,
    update(dt) {
      timeS += dt;
      next(dt);
      if (!job) return;
      job.van?.flash(timeS);
      const patient = s.pedestrians?.casualties().find(p => p.id === job!.id);
      if (!patient && job.call.stage !== 'leave') return end();
      const finished = act(job, patient ?? { x: 0, z: 0 }, dt);
      if (!stepCall(job.call, dt, finished)) return;
      if (job.call.stage === 'done') end();
      else enter(job);
    },
  };
}
