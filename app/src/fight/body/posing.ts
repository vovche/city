// How one fighter holds itself this moment: the recording of the move, settled from the last one,
// breath, crouch and look, what the blows did, then the feet on the floor. Pure.
import { mulQuat, rotate, setAxisAngle } from '../../render/avatars/crowd-math';
import { BONE, BONE_PARENT } from '../../render/avatars/people-bones';
import { createFrame, sampleClip, stands, type FightClips, type Limb } from '../clips';
import type { Corner } from '../events';
import { ahead, type Fighter } from '../fighter';
import { LYING_M } from '../strikes';
import { partOf, type Hurt } from './acting';
import { createFeet } from './feet';
import { createRecoil } from './recoil';
import { createSettler } from './settle';
import { bend, carried, createBody, ease, JOINTS, near, type Body, type Bones } from './skeleton';
import { createSteady } from './steady';
import { createLead, GIVES, LIMBS } from './touch';
import { createBall, headOf } from './volumes';

/** How low a crouch goes, m, and how the back bends for it, rad. */
const CROUCH = { dipM: 0.42, bend: 0.3, rate: 15 };
/** Share of the turn to the other one's face that the head makes, and the most it turns, rad. */
const LOOKS: Partial<Record<Fighter['phase'], number>> = {
  ready: 0.85,
  guarding: 0.7,
  attack: 0.5,
  grab: 0.7,
  reel: 0.25,
  hold: 0.5,
  salute: 0.4,
};
const MOST_LOOK = 0.9;
/** In the air: how far back the body lies, rad; the arms fly up; a spin goes once round in so long. */
const FLIGHT = { lie: 1.35, arch: 0.2, arms: 1.4, out: 0.5, knees: 0.75, rate: 4.6, spinS: 0.62 };
/** Breath: rad of the chest, fresh and spent, and its rate, rad/s. */
const BREATH = { fresh: 0.012, spent: 0.05, rate: 2.6, spentRate: 5.4 };

const v = new Float64Array(3);
const head = createBall();

export const createActor = (own: Bones, corner: Corner) => ({
  corner: corner as Corner,
  body: createBody(own),
  frame: createFrame(),
  settler: createSettler(),
  recoil: createRecoil(),
  feet: createFeet(),
  steady: createSteady(),
  key: '',
  hurt: 'head' as Hurt,
  clockS: corner * 0.55,
  breath: corner * 2,
  look: 0,
  crouch: 0,
  flight: 0,
  guard: 0,
  guardLow: 0.3,
  grip: 0,
  heldGrip: 0,
  met: { limb: 'hand_r' as Limb, weight: 0, at: new Float64Array(3) },
  contact: new Float64Array(3),
  leads: LIMBS.map(createLead),
  given: new Float64Array(GIVES),
  lean: 0,
  x: 0,
  z: 0,
});
export type Actor = ReturnType<typeof createActor>;

export function pose(
  clips: FightClips,
  me: Actor,
  fighter: Fighter,
  other: Body,
  dt: number,
  onStep: (speed: number) => void,
): void {
  const { body, frame, recoil } = me;
  const { place, turn } = body;
  const { local, hipM } = body.bones;
  me.clockS += dt;
  const part = partOf(fighter, me.hurt, me.clockS);
  const key = `${part.clip}|${part.mirrored}|${fighter.acts}`;
  if (key !== me.key) me.settler.change(part.settleS);
  me.key = key;
  sampleClip(clips, part.clip, part.timeS, part.mirrored, frame);
  const flies = fighter.phase === 'air';
  // The hips fly as the bout says, whatever the recording does with them.
  me.flight = flies ? near(me.flight, 1, FLIGHT.rate, dt) : 0;
  if (flies) {
    frame.pelvis[1] = (LYING_M + fighter.y - local[4]!) / hipM;
    fly(me, fighter);
  }
  me.settler.settle(frame, dt);
  recoil.step(dt);

  me.crouch = near(me.crouch, fighter.low ? 1 : 0, CROUCH.rate, dt);
  me.look = near(me.look, LOOKS[fighter.phase] ?? 0, 9, dt);
  const tired = 1 - fighter.health / 160;
  me.breath += dt * (BREATH.rate + (BREATH.spentRate - BREATH.rate) * tired);
  const breath = (BREATH.fresh + (BREATH.spent - BREATH.fresh) * tired) * Math.sin(me.breath);
  const [sin, cos] = ahead(fighter.yaw);
  // Axis across the body: a turn about it bows forward.
  const bow = me.crouch * CROUCH.bend;

  place[0] = fighter.x;
  place[1] = 0;
  place[2] = fighter.z;
  setAxisAngle(0, 1, 0, fighter.yaw, turn, 0);
  headOf(other, head);
  for (let i = 1; i < JOINTS; i++) {
    const parent = BONE_PARENT[i]! * 4;
    if (i === BONE.pelvis) {
      rotate(
        turn,
        0,
        local[3]! + frame.pelvis[0]! * hipM,
        local[4]! + frame.pelvis[1]! * hipM,
        local[5]! + frame.pelvis[2]! * hipM,
        v,
        0,
      );
      for (let k = 0; k < 3; k++) place[3 + k] = place[k]! + v[k]!;
    } else carried(body, i);
    mulQuat(turn, parent, frame.turns, (i - 1) * 4, turn, i * 4);
    if (i === BONE.spine_01) bend(turn, i, cos * bow * 0.5, 0, -sin * bow * 0.5);
    else if (i === BONE.spine_02)
      bend(turn, i, cos * (bow * 0.5 + breath), 0, -sin * (bow * 0.5 + breath));
    else if (i === BONE.neck_01) turnHead(me, i, 0.45);
    else if (i === BONE.head) turnHead(me, i, 1);
    recoil.apply(turn, i);
  }

  const clip = clips.clips[part.clip];
  const vx = dt > 0 ? (fighter.x - me.x) / dt : 0;
  const vz = dt > 0 ? (fighter.z - me.z) / dt : 0;
  me.x = fighter.x;
  me.z = fighter.z;
  const { phase } = fighter;
  me.feet.step(
    body,
    {
      stands: [
        stands(clip, 'l', part.timeS, part.mirrored),
        stands(clip, 'r', part.timeS, part.mirrored),
      ],
      rooted: phase !== 'air' && phase !== 'down' && phase !== 'out',
      vx: Math.abs(vx) < 9 ? vx : 0,
      vz: Math.abs(vz) < 9 ? vz : 0,
      leanX: sin * me.lean + recoil.hips[0]!,
      leanZ: cos * me.lean + recoil.hips[2]!,
      dip: me.crouch * CROUCH.dipM - recoil.hips[1]!,
    },
    dt,
    onStep,
  );
}

/** Lays the whole body back in the air, or spins it round its own length. */
function fly({ frame: { turns }, flight }: Actor, { prone, frames }: Fighter): void {
  const own = (bone: number): number => bone - 1;
  if (prone) {
    const round = (1 - ease(frames / 60 / FLIGHT.spinS)) * 2 * Math.PI;
    rotate(turns, own(BONE.pelvis) * 4, 0, round, 0, v, 0);
    bend(turns, own(BONE.pelvis), v[0]!, v[1]!, v[2]!);
    return;
  }
  bend(turns, own(BONE.pelvis), -flight * FLIGHT.lie, 0, 0);
  bend(turns, own(BONE.spine_01), -flight * FLIGHT.arch, 0, 0);
  bend(turns, own(BONE.spine_02), -flight * FLIGHT.arch, 0, 0);
  bend(turns, own(BONE.upperarm_l), -flight * FLIGHT.arms, flight * FLIGHT.out, 0);
  bend(turns, own(BONE.upperarm_r), -flight * FLIGHT.arms, -flight * FLIGHT.out, 0);
  // Limp legs, not quite alike.
  bend(turns, own(BONE.calf_l), flight * FLIGHT.knees, 0, 0);
  bend(turns, own(BONE.calf_r), flight * FLIGHT.knees * 0.7, 0, 0);
}

/** Turns the neck or the head towards the face of the other one. */
function turnHead(me: Actor, i: number, share: number): void {
  if (me.look < 0.01) return;
  const { place, turn } = me.body;
  rotate(turn, i * 4, 0, 0, 1, v, 0);
  const at = BONE.neck_01 * 3;
  let dx = head[0]! - place[at]!,
    dy = head[1]! - place[at + 1]! - 0.1,
    dz = head[2]! - place[at + 2]!;
  const far = Math.hypot(dx, dy, dz) || 1;
  dx /= far;
  dy /= far;
  dz /= far;
  const ax = v[1]! * dz - v[2]! * dy,
    ay = v[2]! * dx - v[0]! * dz,
    az = v[0]! * dy - v[1]! * dx;
  const size = Math.hypot(ax, ay, az);
  if (size < 1e-4) return;
  const angle = Math.min(MOST_LOOK, Math.atan2(size, v[0]! * dx + v[1]! * dy + v[2]! * dz));
  const k = (angle * me.look * share) / size;
  bend(turn, i, ax * k, ay * k, az * k);
}
