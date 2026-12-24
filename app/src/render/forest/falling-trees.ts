// Trees that were knocked over: each tips over its foot, lies for a while and sinks away. Pure.

/** Time from the first lean to the ground, s. */
const FALL_S = 1.9;
/** It lies this long, then sinks into the ground for a second, s. */
const LIE_S = 14;
const SINK_S = 2;
/** Angle at which a trunk of the usual crown comes to rest, radians. */
const DOWN = 1.42;

export interface FallingTree {
  readonly plant: number;
  /** Horizontal axis it turns around. */
  readonly axisX: number;
  readonly axisZ: number;
  angle: number;
  /** Way down into the ground, 0..1. */
  sunk: number;
  age: number;
}

export function createFallingTrees() {
  const trees: FallingTree[] = [];
  return {
    trees,
    /** `dx, dz`: where it falls to. */
    add(plant: number, dx: number, dz: number): void {
      const long = Math.hypot(dx, dz) || 1;
      trees.push({ plant, axisX: dz / long, axisZ: -dx / long, angle: 0, sunk: 0, age: 0 });
    },
    /** Lets time pass; true while something moves. */
    update(seconds: number): boolean {
      for (let i = trees.length - 1; i >= 0; i--) {
        const tree = trees[i]!;
        tree.age += seconds;
        const t = Math.min(tree.age / FALL_S, 1);
        // Slow at first, fast at the end, and one small spring on the boughs.
        const over = Math.min(Math.max(tree.age - FALL_S, 0) / 0.5, 1);
        tree.angle = DOWN * t * t * t - Math.sin(over * Math.PI) * 0.06;
        tree.sunk = Math.min(Math.max(tree.age - FALL_S - LIE_S, 0) / SINK_S, 1);
        if (tree.sunk >= 1) trees.splice(i, 1);
      }
      return trees.length > 0;
    },
  };
}
