// The stages of a detention and how long each lasts. Pure; time passes only with the game's steps,
// so a hidden tab serves nothing.

export const PHASES = [
  'cuff',
  'escort',
  'board',
  'drive',
  'unload',
  'walkIn',
  'desk',
  'process',
  'lead',
  'cell',
  'open',
  'done',
] as const;
export type Phase = (typeof PHASES)[number];

/** Time behind bars, s. */
export const SENTENCE_S = 60;
export const BOARD_S = 2.86;
export const UNLOAD_S = 2.54;
/** Least and longest time of a stage, s. It ends early when the scene reports it is finished. */
const LIMITS: Record<Phase, readonly [number, number]> = {
  cuff: [3, 3],
  escort: [1, 8],
  board: [BOARD_S, BOARD_S],
  drive: [3, 50],
  unload: [UNLOAD_S, UNLOAD_S],
  walkIn: [1.5, 14],
  desk: [4, 4],
  process: [11, 11],
  lead: [1.5, 18],
  cell: [SENTENCE_S, SENTENCE_S],
  // Long enough to walk out through the whole house.
  open: [1.5, 90],
  done: [Infinity, Infinity],
};

export interface Detention {
  phase: Phase;
  /** Time spent in the stage, s. */
  timeS: number;
}

export const beginDetention = (): Detention => ({ phase: 'cuff', timeS: 0 });

/** Back in the cell after a reload, with this much still to serve. */
export function resumeDetention(leftS: number): Detention {
  const left = Math.min(SENTENCE_S, Math.max(1, leftS));
  return { phase: 'cell', timeS: SENTENCE_S - left };
}

export const sentenceLeft = ({ phase, timeS }: Detention): number => {
  if (phase === 'cell') return Math.max(0, SENTENCE_S - timeS);
  return phase === 'open' || phase === 'done' ? 0 : SENTENCE_S;
};

/** One step; `finished` says the scene of the stage is over. True when a new stage began. */
export function stepDetention(
  detention: Detention,
  dt: number,
  finished: boolean,
  pickup = true,
): boolean {
  if (detention.phase === 'done') return false;
  detention.timeS += Math.max(0, dt);
  const [least, most] = LIMITS[detention.phase];
  if (detention.timeS < most && !(finished && detention.timeS >= least)) return false;
  // A fully blocked street has no safe spot to stage the vehicle. Cut to
  // reception at the end of the arrest. The sentence stays unchanged.
  detention.phase =
    detention.phase === 'cuff' && !pickup ? 'desk' : PHASES[PHASES.indexOf(detention.phase) + 1]!;
  detention.timeS = 0;
  return true;
}
