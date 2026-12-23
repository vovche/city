import { describe, expect, test } from 'bun:test';
import { respawnGroundReady } from '../../src/app/city-respawn';
import { createNearProbe } from '../../src/drive/city-collision';

const chunks = [
  { id: 'west', centre: [-50, 0] as const, bounds: [-100, -100, 0, 100] as const },
  { id: 'east', centre: [50, 0] as const, bounds: [0, -100, 100, 100] as const },
];

describe('respawn ground', () => {
  test('without streaming the ground is always there', () => {
    expect(respawnGroundReady(null, 0, 0)).toBe(true);
  });

  test('waits for the near tile under the destination and around it', () => {
    const variants = new Map<string, string>();
    const probe = createNearProbe(chunks, variants);
    expect(respawnGroundReady(probe, 20, 0)).toBe(false);
    variants.set('east', 'near');
    // The road a few dozen metres away belongs to the neighbour tile.
    expect(respawnGroundReady(probe, 20, 0)).toBe(false);
    variants.set('west', 'far');
    expect(respawnGroundReady(probe, 20, 0)).toBe(false);
    variants.set('west', 'near');
    expect(respawnGroundReady(probe, 20, 0)).toBe(true);
  });
});
