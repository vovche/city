// Which cars stand still, and so have their shadow in the sun map, which is drawn only now and
// then. A car that was pushed away leaves the map once, and enters it again once it rests.

/** Places are compared in steps of this, m. */
const STEPS_PER_M = 25;
/** The map is asked for again at most this often, s. */
const LEAST_WAIT_S = 0.25;

/** One number for the place of a car; two cars never stand on the same spot. */
export function placeKey(x: number, z: number): number {
  const a = Math.imul(Math.round(x * STEPS_PER_M), 73_856_093);
  const b = Math.imul(Math.round(z * STEPS_PER_M), 19_349_663);
  return (a ^ b) & 0x3fffffff;
}

export interface StandingCars {
  /** Starts the walk over the standing cars of a frame. */
  begin(): void;
  /** Notes a standing car, `near`: inside the map; true while its shadow is in the map. */
  see(key: number, near: boolean): boolean;
  /** True when the map shows other cars than those that rest near it now. */
  end(seconds: number): boolean;
  /** The map is drawn anew: first forget, then tell every car that casts. */
  clearCast(): void;
  cast(key: number): void;
}

export function createStandingCars(): StandingCars {
  let before = new Set<number>();
  let now = new Set<number>();
  const inMap = new Set<number>();
  /** Were there when the map was drawn and did not get in: beyond its rim. Asking again is vain. */
  const outside = new Set<number>();
  /** Cars near the map that rest and are missing in it, and cars of the map that are still there. */
  let missing = 0;
  let found = 0;
  let wait = 0;
  return {
    begin() {
      [before, now] = [now, before];
      now.clear();
      missing = found = 0;
    },
    see(key, near) {
      now.add(key);
      const there = inMap.has(key);
      if (there) found++;
      else if (near && before.has(key) && !outside.has(key)) missing++;
      return there;
    },
    end(seconds) {
      wait -= seconds;
      if (wait > 0 || (missing === 0 && found >= inMap.size)) return false;
      wait = LEAST_WAIT_S;
      return true;
    },
    clearCast() {
      inMap.clear();
      outside.clear();
      for (const key of now) outside.add(key);
    },
    cast(key) {
      inMap.add(key);
      outside.delete(key);
    },
  };
}
