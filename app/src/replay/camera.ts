// The cameras of a replay: a few angles that take turns, none of them inside a house.
export interface Point {
  x: number;
  y: number;
  z: number;
}

export type ShotName = 'chase' | 'side' | 'orbit' | 'roadside' | 'drone';

export const SHOTS: readonly ShotName[] = ['chase', 'roadside', 'orbit', 'side', 'drone'];
export const SHOT_TITLES: Record<ShotName, string> = {
  chase: 'ззаду',
  side: 'збоку',
  orbit: 'навколо',
  roadside: 'з узбіччя',
  drone: 'з дрона',
};
/** How long a shot lasts when the cameras take turns, s. */
export const SHOT_S = 3.5;

export interface Framing {
  eye: Point;
  aim: Point;
}

export interface ShotInput {
  shot: ShotName;
  subject: Point & { yaw: number };
  /** 1 for a person, more for a car or an aircraft. */
  scale: number;
  /** Seconds since the shot began. */
  age: number;
  /** Where the subject will be shortly after the shot began, for the camera that stands. */
  ahead: Point;
  /** A house stands at this point, at this height. */
  blocked(point: Point): boolean;
}

const STEPS = 12;

/** The furthest point from `aim` towards `eye` before the first house; above it if there is none. */
export function clearView(aim: Point, eye: Point, blocked: (point: Point) => boolean): Point {
  let free = aim;
  for (let i = 1; i <= STEPS; i++) {
    const k = i / STEPS;
    const point = {
      x: aim.x + (eye.x - aim.x) * k,
      y: aim.y + (eye.y - aim.y) * k,
      z: aim.z + (eye.z - aim.z) * k,
    };
    if (blocked(point))
      // Hard against a wall the view would be all wall: look down from above instead.
      return k < 0.4
        ? { x: aim.x + (eye.x - aim.x) * 0.1, y: aim.y + 6, z: aim.z + (eye.z - aim.z) * 0.1 }
        : free;
    free = point;
  }
  return eye;
}

export function frameShot({ shot, subject, scale, age, ahead, blocked }: ShotInput): Framing {
  const fx = -Math.sin(subject.yaw);
  const fz = -Math.cos(subject.yaw);
  const aim = { x: subject.x, y: subject.y + 1, z: subject.z };
  const at = (forward: number, right: number, up: number, from: Point = subject): Point => ({
    x: from.x + (fx * forward - fz * right) * scale,
    y: from.y + up * scale,
    z: from.z + (fz * forward + fx * right) * scale,
  });
  let eye: Point;
  if (shot === 'chase') eye = at(-5, 0, 2);
  else if (shot === 'side') eye = at(1, 4.5, 0.9);
  else if (shot === 'drone') eye = at(-4, 2, 9);
  else if (shot === 'orbit') {
    const turn = age * 0.6 + 0.8;
    eye = {
      x: subject.x + Math.sin(turn) * 5.5 * scale,
      y: subject.y + 1.8 * scale,
      z: subject.z + Math.cos(turn) * 5.5 * scale,
    };
  } else eye = { x: ahead.x + fz * 5, y: ahead.y + 1.4, z: ahead.z - fx * 5 };
  return { eye: clearView(aim, eye, blocked), aim };
}
