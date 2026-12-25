// The stages of one ambulance call. Pure; time passes only with the game's steps.

export const CALL = ['wait', 'arrive', 'walk', 'treat', 'carry', 'leave', 'done'] as const;
export type CallStage = (typeof CALL)[number];

/** Least and longest time of a stage, s. It ends early when the scene reports it is finished. */
const LIMITS: Record<CallStage, readonly [number, number]> = {
  wait: [6, 6],
  arrive: [2, 25],
  walk: [1, 12],
  treat: [6, 6],
  carry: [1, 12],
  leave: [2, 10],
  done: [Infinity, Infinity],
};

export interface Call {
  stage: CallStage;
  timeS: number;
}

export const newCall = (): Call => ({ stage: 'wait', timeS: 0 });

/** True when a new stage began. */
export function stepCall(call: Call, dt: number, finished: boolean): boolean {
  if (call.stage === 'done') return false;
  call.timeS += Math.max(0, dt);
  const [least, most] = LIMITS[call.stage];
  if (call.timeS < most && !(finished && call.timeS >= least)) return false;
  call.stage = CALL[CALL.indexOf(call.stage) + 1]!;
  call.timeS = 0;
  return true;
}
