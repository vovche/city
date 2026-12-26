// The calendar as data: a day has a name, a short true explanation and one quest made of steps.
// A step is a thing standing in the town; new mechanics are new combinations of these fields.

export interface Ask {
  q: string;
  options: readonly string[];
  /** Index of the right option. */
  answer: number;
}

export interface Step {
  /** Drawn thing, a key of render/holiday-shapes.ts. */
  shape: string;
  /** What it looks like once the step is done; the same when absent; 'none' = picked up. */
  after?: string;
  name: string;
  /** On the hint after «G — ». */
  verb: string;
  /** Told when the step is done. */
  fact: string;
  /** A question to answer first: identify, match, care or quiz. */
  ask?: Ask;
  /** A short comprehension question after the description has been read. */
  check?: Ask;
  /** Picture of the step, a file of public/assets/quests/; the shape's when absent. */
  art?: string;
  /** The step is a photograph: the screen flashes. */
  photo?: boolean;
}

export interface Day {
  /** `MM-DD` */
  day: string;
  name: string;
  about: string;
  /** false: no observance worth telling, a discovery quest instead. */
  observance: boolean;
  /** Its things make sense only in winter: snow lies round each of them. */
  snow?: boolean;
  task: string;
  steps: readonly Step[];
  /** Opens when every other step is done: deliver, decorate, build. */
  goal?: Step;
  /** Money paid once. */
  reward: number;
}

export const ask = (q: string, answer: number, ...options: string[]): Ask => ({
  q,
  options,
  answer,
});

/** A thing to pick up and carry to the goal. */
export const take = (shape: string, name: string, fact: string, check?: Ask): Step => ({
  shape,
  after: 'none',
  name,
  verb: 'взяти',
  fact,
  check,
});

/** A thing to photograph and name. */
export const snap = (shape: string, name: string, fact: string, question?: Ask): Step => ({
  shape,
  name,
  verb: 'сфотографувати',
  fact,
  ask: question,
  photo: true,
});

/** A thing to look at and answer about. */
export const quiz = (shape: string, name: string, question: Ask, fact: string): Step => ({
  shape,
  name,
  verb: 'розглянути',
  fact,
  ask: question,
});
