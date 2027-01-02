import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { createBodies } from '../../src/fight/body/bodies';
import type { Bones } from '../../src/fight/body/skeleton';
import { createBout } from '../../src/fight/bout';
import { parseFightClips } from '../../src/fight/clips';
import { FPS, FRAME_S, NO_ORDERS } from '../../src/fight/fighter';
import { createMind, TEMPERS } from '../../src/fight/mind';
import { parseCrowd, rigOf } from '../../src/render/avatars/crowd-data';
import { BONE, BONE_PARENT } from '../../src/render/avatars/people-bones';

const read = (name: string): Uint8Array =>
  new Uint8Array(readFileSync(new URL(`../../public/people/${name}`, import.meta.url)));
const clips = parseFightClips(read('fight.bin'));
async function bonesOf(body: string): Promise<Bones> {
  const restPlace = rigOf(await parseCrowd(read(`player/${body}.bin`), MeshoptDecoder), 0);
  const local = new Float32Array(restPlace);
  BONE_PARENT.forEach((parent, i) => {
    if (parent >= 0) for (let k = 0; k < 3; k++) local[i * 3 + k]! -= restPlace[parent * 3 + k]!;
  });
  return { local, restPlace, hipM: restPlace[BONE.pelvis * 3 + 1]! };
}
const pair = [await bonesOf('man'), await bonesOf('woman')] as const;
const at = (place: ArrayLike<number>, bone: number): number[] =>
  [0, 1, 2].map(k => place[bone * 3 + k]!);
const apart = (a: readonly number[], b: readonly number[]): number =>
  Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

test('two bodies move without jumps, stand on their feet and never stretch a limb', () => {
  const bout = createBout(clips);
  const bodies = createBodies(clips, pair);
  const minds = [createMind(0, TEMPERS.hard, 3), createMind(1, TEMPERS.hard, 53)] as const;
  let slide = 0;
  let stood = 0;
  let before = [new Float64Array(69), new Float64Array(69)];
  let modes = ['', '', '', ''];
  let fresh = true;
  for (let f = 0; f < FPS * 30; f++) {
    bout.step([minds[0](bout), minds[1](bout)]);
    const events = bout.events.splice(0);
    if (events.some(({ type }) => type === 'round')) {
      bodies.reset();
      fresh = true;
    }
    bodies.frame(bout.fighters, bout, events, FRAME_S);
    bodies.bodies.forEach(({ place }, i) => {
      for (const [upper, lower] of [
        [BONE.thigh_l, BONE.calf_l],
        [BONE.calf_r, BONE.foot_r],
        [BONE.lowerarm_l, BONE.hand_l],
      ] as const) {
        const rest = pair[i]!.restPlace;
        expect(apart(at(place, upper), at(place, lower))).toBeCloseTo(
          apart(at(rest, upper), at(rest, lower)),
          2,
        );
      }
      for (const [foot, bone] of [BONE.ball_l, BONE.ball_r].entries()) {
        const mode = bodies.feet[i]![foot]!.mode;
        const key = i * 2 + foot;
        if (!fresh && mode === 'planted' && modes[key] === 'planted') {
          stood++;
          const [x, , z] = at(place, bone);
          slide += Math.hypot(x! - before[i]![bone * 3]!, z! - before[i]![bone * 3 + 2]!);
        }
        modes[key] = mode;
      }
      // Half a metre in a sixtieth of a second is no movement of a body any more.
      if (!fresh)
        expect(apart(at(place, BONE.pelvis), at(before[i]!, BONE.pelvis))).toBeLessThan(0.2);
      for (let bone = 1; bone < 23; bone++) expect(place[bone * 3 + 1]!).toBeGreaterThan(-0.03);
      before[i] = Float64Array.from(place);
    });
    fresh = false;
  }
  expect(stood).toBeGreaterThan(1000);
  // A foot that stands stays where it stands.
  expect(slide / stood).toBeLessThan(0.0006);
});

test('the fist of a cross meets the head it is meant for', () => {
  const bout = createBout(clips);
  const bodies = createBodies(clips, pair);
  const step = (first = NO_ORDERS) => {
    bout.step([first, NO_ORDERS]);
    const events = bout.events.splice(0);
    return { events, marks: bodies.frame(bout.fighters, bout, events, FRAME_S) };
  };
  while (bout.rounds.stage !== 'fight') step();
  bout.fighters[0].z = -0.47;
  bout.fighters[1].z = 0.47;
  for (let i = 0; i < 20; i++) step();
  let result = step({ ...NO_ORDERS, pressed: 'rp' });
  for (let i = 0; i < FPS && !result.events.some(e => e.type === 'hit'); i++) result = step();
  const [mark] = result.marks;
  expect(mark?.event.type).toBe('hit');
  const [striker, struck] = bodies.bodies;
  const hand = at(striker!.place, BONE.hand_r);
  // The glove is some ten centimetres long, and the head has its own size.
  expect(apart(hand, at(struck!.place, BONE.head))).toBeLessThan(0.36);
  expect(apart(mark!.at, hand)).toBeLessThan(0.3);
});
