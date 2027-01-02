// The lamps over the ring in the evening. On the pages of the town they are lamps like those of the
// streets; the classic renderer knows too few lamps, so there the bodies and the ring shine a little.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { fromRing } from '../fight/place';
import { LIGHT_KIND } from '../render/city/night/light-sites';
import type { CityTime } from '../render/okh-art/city-time';
import type { Session } from './session';

const TILE = 'arena';
const LAMPS = { outM: 2.6, upM: 5.6, white: 1 };
/** Who stands in that light: the two in the ring, their gloves, the crowd. */
const PEOPLE = /^ped-crowd-(fighter|gloves|arena)/;
/** Light of the lamps on them, share of their colour. */
const ON_PEOPLE: Record<CityTime, number> = { day: 0, dusk: 0.2, night: 0.5 };
/** How often new bodies are looked for, s. */
const LOOK_S = 0.5;

export interface ArenaLight {
  frame(dt: number): void;
  dispose(): void;
}

export function createArenaLight(s: Session, groundY: number): ArenaLight {
  /** The evening of the pages may come later than the ring. */
  let town: Session['townLights'] = null;
  const sites = [-1, 1].flatMap(x =>
    [-1, 1].map(z => ({
      ...fromRing(x * LAMPS.outM, z * LAMPS.outM),
      y: groundY + LAMPS.upM,
      kind: LIGHT_KIND.lamp,
      white: LAMPS.white,
    })),
  );
  let wait = 0;
  let level = -1;
  return {
    frame(dt) {
      if (!town && s.townLights) (town = s.townLights).setTile(TILE, sites);
      if (town) return;
      const now = ON_PEOPLE[s.params.time];
      if (now === level && (wait -= dt) > 0) return;
      level = now;
      wait = LOOK_S;
      for (const { name, material } of s.scene.meshes) {
        if (!material || !PEOPLE.test(name)) continue;
        const { emissiveColor } = material as StandardMaterial;
        if (emissiveColor.r !== now)
          (material as StandardMaterial).emissiveColor = new Color3(now, now, now);
      }
    },
    dispose: () => town?.drop(TILE),
  };
}
