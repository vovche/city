// The player's health: what falls and blows take, and how it comes back. Pure.

export const HEALTH = {
  max: 100,
  /** Drops up to here cost nothing: jumps and steps, m. */
  safeDropM: 1.2,
  /** A drop of this height takes this much, m and points. */
  knownDropM: 3,
  knownDamage: 40,
  /** A higher drop is the end whatever the health, m. */
  deadlyDropM: 5,
  /** One blow of a passer-by: the third in a row from full health knocks out. */
  blow: 34,
  /** Seconds without damage before it comes back, and how fast, points per second. */
  restS: 6,
  regenPerS: 5,
} as const;

/** Damage of a drop, m; `Infinity` for a deadly one. */
export function fallDamage(drop: number): number {
  if (drop > HEALTH.deadlyDropM) return Infinity;
  if (drop <= HEALTH.safeDropM) return 0;
  const share = (drop - HEALTH.safeDropM) / (HEALTH.knownDropM - HEALTH.safeDropM);
  return share * HEALTH.knownDamage;
}

export interface Health {
  value(): number;
  /** Takes health away; true when none is left. */
  heal(points: number): void;
  damage(points: number): boolean;
  update(dt: number): void;
  reset(): void;
}

export function createHealth(): Health {
  let value: number = HEALTH.max;
  let calm = 0;
  return {
    value: () => value,
    heal(points) {
      if (value > 0 && points > 0) value = Math.min(HEALTH.max, value + points);
    },
    damage(points) {
      if (!(points > 0)) return value <= 0;
      value = Math.max(0, value - points);
      calm = 0;
      return value <= 0;
    },
    update(dt) {
      calm += dt;
      if (calm > HEALTH.restS && value > 0)
        value = Math.min(HEALTH.max, value + HEALTH.regenPerS * dt);
    },
    reset() {
      value = HEALTH.max;
      calm = 0;
    },
  };
}
