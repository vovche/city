// The people round the ring. They stand, clap along, and throw their hands up when a blow lands;
// those who would stand before the eye of a bout are not drawn.
import type { Scene } from '@babylonjs/core/scene';
import { ARENA_AT, fromRing, sideAt, STANDS } from '../../fight/place';
import { rigOf, type CrowdData } from '../avatars/crowd-data';
import { levelOf } from '../avatars/crowd-format';
import { createCrowdPose, createCrowdRig, writeCrowdPose } from '../avatars/crowd-pose';
import { createCrowdRenderer, ROW_FLOATS } from '../avatars/crowd-renderer';
import { dress } from '../avatars/crowd-wardrobe';
import type { PeopleClips } from '../avatars/people-clips';
import { PEOPLE_VARIANTS } from '../avatars/people-variants';

const PLACE_M = 0.66;
/** Time between two poses of one person, s, and into how many groups they fall. */
const POSE_S = { calm: 0.1, loud: 0.05 };
const GROUPS = 3;
/** Nobody is drawn who stands nearer to the eye than this share of the way to the ring. */
const HIDE = { beforeM: 1.2, wideM: 3.4 };
/** Joy fades in about this long, s. */
const CALM_S = 2.2;
/** Seats that stay empty, so that the rows look like people and not like a fence. */
const EMPTY_EVERY = 9;

export interface ArenaFans {
  /** A blow: 0.3 = a good one, 1 = the end of a round. */
  cheer(joy: number): void;
  /** `eye`, in the ring, looks at the middle; null = the town looks from outside. */
  frame(dt: number, eye: { x: number; z: number } | null): void;
  dispose(): void;
}

/** `share` of the places are taken. */
export function createArenaFans(
  scene: Scene,
  data: CrowdData,
  clips: PeopleClips,
  groundY: number,
  share: number,
): ArenaFans {
  const columns = Math.floor((STANDS.halfM * 2) / PLACE_M);
  const places = [0, 1, 2, 3].flatMap(side =>
    Array.from({ length: STANDS.rows * columns }, (_, n) => {
      const row = Math.floor(n / columns);
      const seed = (side * 1009 + n * 197 + 113) % 809;
      const along = ((n % columns) - (columns - 1) / 2) * PLACE_M + ((seed % 7) - 3) * 0.025;
      const at = sideAt(side, STANDS.fromM + row * STANDS.rowM + ((seed % 5) - 2) * 0.03, along);
      return { ...at, seed, y: groundY + STANDS.firstM + row * STANDS.riseM };
    }),
  );
  const taken = places.filter(({ seed }, i) => i % EMPTY_EVERY !== 4 && (seed % 100) / 100 < share);
  const variants = PEOPLE_VARIANTS.filter(({ shape }) =>
    ['manSlim', 'womanSlim', 'manFull'].includes(shape),
  );
  const crowd = createCrowdRenderer(scene, data, { name: 'ped-crowd-arena', rows: taken.length });
  const rigs = new Map<number, ReturnType<typeof createCrowdRig>>();
  let clock = 0;
  let joy = 0;
  let next = 0;
  let group = 0;
  let eye: { x: number; z: number } | null = null;

  crowd.beginList();
  const pose = taken.map(({ x, z, y, seed }, row) => {
    const variant = variants[seed % variants.length]!;
    const index = data.manifest.shapes.findIndex(({ key }) => key === variant.shape);
    const shape = data.manifest.shapes[index]!;
    if (!rigs.has(index)) rigs.set(index, createCrowdRig(rigOf(data, index), clips));
    const look = dress(
      { id: seed + row, variant, look: seed % 2 ? 'a' : 'b', habit: 'plain', running: false, evening: false }, // prettier-ignore
      shape,
    );
    crowd.setLook(row, look, shape);
    for (const part of look.parts) crowd.add(levelOf(shape.parts[part]!, 1), row);
    const body = createCrowdPose();
    const at = fromRing(x, z);
    const yaw = ARENA_AT.yaw + Math.atan2(-x, -z) + ((seed % 7) - 3) * 0.06;
    const scale = variant.heightM / shape.heightM;
    Object.assign(body, { x: at.x, z: at.z, y, scale });
    body.root[1] = Math.sin(yaw / 2);
    body.root[3] = Math.cos(yaw / 2);
    const rig = rigs.get(index)!;
    /** How easily this one is carried away, 0 … 1. */
    const calm = 0.12 + ((seed * 7) % 53) / 75;
    let loud = 0;
    return () => {
      const before = eye ? x * eye.x + z * eye.z : 0;
      const far = eye ? Math.hypot(eye.x, eye.z) || 1 : 1;
      const wide = eye ? Math.abs(x * eye.z - z * eye.x) / far : 0;
      const hidden = eye && before / far > HIDE.beforeM && wide < HIDE.wideM;
      loud += ((joy > calm ? 1 : 0) - loud) * 0.35;
      const wild = joy > 0.7 && seed % 3 > 0;
      body.act = loud > 0.02 ? (wild ? 'cheer' : seed % 4 ? 'clap' : 'wave_both') : 'clap';
      body.actWeight = loud;
      body.actS = clock * (0.9 + (seed % 5) * 0.06) + seed * 0.235;
      body.timeS = clock + seed * 0.31;
      body.scale = hidden ? 1e-4 : scale;
      writeCrowdPose(rig, body, crowd.rows, row * ROW_FLOATS);
    };
  });
  crowd.endList();
  for (const each of pose) each();
  crowd.uploadRows(0, taken.length);

  return {
    cheer(add) {
      joy = Math.min(1.2, Math.max(joy, add));
    },
    frame(dt, from) {
      clock += dt;
      joy *= Math.exp(-dt / CALM_S);
      const turned =
        !!from !== !!eye || (from && eye && Math.hypot(from.x - eye.x, from.z - eye.z) > 0.4);
      if (!turned && clock < next) return;
      next = clock + (joy > 0.1 ? POSE_S.loud : POSE_S.calm);
      if (turned) eye = from && { ...from };
      group = (group + 1) % GROUPS;
      const size = Math.ceil(taken.length / GROUPS);
      const [first, last] = turned ? [0, taken.length] : [group * size, Math.min(taken.length, (group + 1) * size)]; // prettier-ignore
      for (let i = first; i < last; i++) pose[i]!();
      crowd.uploadRows(first, last);
    },
    dispose: () => crowd.dispose(),
  };
}
