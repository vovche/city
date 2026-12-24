// Damage of the driven car: only looks. It steams when it is bad and mends itself in peace.

/** After this long without a hit the car is as good as new, s. */
const REPAIR_AFTER_S = 25;
/** From this damage on the engine steams, 0…1. */
const STEAM_FROM = 0.45;
/** Puffs per second at full damage. */
const STEAM_PER_S = 7;

export interface PlayerDamage {
  amount(): number;
  /** Returns the whole damage after the blow. */
  add(amount: number): number;
  /** Returns true in the moment the car has mended itself. */
  update(dt: number): boolean;
  /** Puffs of steam due in this frame. */
  steam(dt: number): number;
  /** Another car, or the same one after a rest: as new. */
  reset(): void;
}

export function createPlayerDamage(): PlayerDamage {
  let damage = 0;
  let calm = 0;
  let owed = 0;
  return {
    amount: () => damage,
    add(amount) {
      if (amount > 0) calm = 0;
      return (damage = Math.min(1, damage + amount));
    },
    update(dt) {
      if (damage === 0) return false;
      calm += dt;
      if (calm < REPAIR_AFTER_S) return false;
      damage = 0;
      return true;
    },
    steam(dt) {
      if (damage < STEAM_FROM) return 0;
      owed += STEAM_PER_S * damage * dt;
      const due = Math.floor(owed);
      owed -= due;
      return due;
    },
    reset() {
      damage = calm = owed = 0;
    },
  };
}
