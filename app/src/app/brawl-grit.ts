// How much the player takes: a blow makes them stagger until their health is gone. Pure.
import { createHealth, HEALTH } from '../game/health';

export interface Grit {
  /** A blow; 'fall' when the player goes down. */
  hit(timeS?: number): 'stagger' | 'fall';
}

/** Health of its own, for where the game has none to share. */
function ownHealth(): () => boolean {
  const health = createHealth();
  return () => {
    const out = health.damage(HEALTH.blow);
    if (out) health.reset();
    return out;
  };
}

/** `hurt` takes the health of one blow and tells whether none is left (vitals.ts). */
export function createGrit(hurt: () => boolean = ownHealth()): Grit {
  return { hit: () => (hurt() ? 'fall' : 'stagger') };
}
