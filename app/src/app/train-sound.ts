// The city trains and the level crossings for the ear: wheels that grow and fade with distance,
// one horn before a crossing, and a bell while the crossing is closed.
import { listener, shelter } from '../audio/listener';
import {
  BELL_CARRY,
  HORN_CARRY,
  hornPosts,
  nearestOnTrain,
  passedPost,
  TRAIN_CARRY,
  trainMix,
  type Place,
} from '../audio/train-mix';
import {
  bellLoops,
  playHorn,
  ROLL_MPS,
  rollingLoops,
  type FollowingLoop,
} from '../audio/train-voices';
import type { Session } from './session';

const UPDATE_S = 0.1;
/** Once the arms are down everybody has been warned: the bell goes on more quietly. */
const ARMS_DOWN_SHARE = 0.5;

interface Followed {
  roll: FollowingLoop;
  /** Horn posts going up and down the route. */
  posts: { 1: number[]; '-1': number[] };
  arc: number;
  direction: 1 | -1;
}

export function createTrainSound(s: Session): (dt: number) => void {
  const rolling = rollingLoops(s.audio);
  const bell = bellLoops(s.audio);
  let source = s.crossings;
  let trains: Followed[] = [];
  let bells: FollowingLoop[] = [];
  let wait = 0;
  const near: Place = { x: 0, y: 0, z: 0 };

  const silence = (): void => {
    for (const { roll } of trains) roll(null);
    for (const ring of bells) ring(null);
  };
  s.onDispose(silence);

  return dt => {
    wait -= dt;
    // While the city stands still nobody calls the loops, and they fade out by themselves.
    if (wait > 0 || dt <= 0) return;
    wait = UPDATE_S;
    if (source !== s.crossings) {
      silence();
      source = s.crossings;
      trains = [];
      bells = [];
    }
    const at = listener(s);
    if (!source || !at || s.editor) return silence();
    const right = s.scene.activeCamera?.getWorldMatrix().m;
    const cover = shelter(s);

    source.heardTrains().forEach((train, i) => {
      const { arc, direction, speed, head, tail } = train;
      const known = (trains[i] ??= {
        roll: rolling(),
        posts: { 1: hornPosts(train.crossingArcs, 1), '-1': hornPosts(train.crossingArcs, -1) },
        arc,
        direction,
      });
      const mix = trainMix(nearestOnTrain(head, tail, at, near), at, right, cover, TRAIN_CARRY);
      known.roll(speed > 0 ? mix : null, speed / ROLL_MPS);
      if (direction === known.direction && passedPost(known.posts[direction], known.arc, arc)) {
        const horn = trainMix(head, at, right, cover, HORN_CARRY);
        if (horn) playHorn(s.audio, horn);
      }
      known.arc = arc;
      known.direction = direction;
    });

    source.forEachCrossing((i, place, closed, arm) => {
      const ring = (bells[i] ??= bell());
      const mix = closed ? trainMix(place, at, right, cover, BELL_CARRY) : null;
      if (mix && arm >= 1) mix.gain *= ARMS_DOWN_SHARE;
      ring(mix);
    });
  };
}
