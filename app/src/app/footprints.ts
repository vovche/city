// The player's footprints in the running game: read from the feet of the own body as it is drawn,
// so they lie where the soles came down in any camera.
import { createTread, printKind, type PrintKind, type Sole } from '../drive/footprints';
import { GROUND_KIND } from '../render/city/ground-kinds';
import { createFootprintMarks } from '../render/footprint-marks';
import { iceAt } from '../season/ice';
import { seasonNow } from '../season/state';
import { weatherNow } from '../weather/state';
import type { Session } from './session';

/** Prints that lie at the same time: a phone keeps the last steps only. */
const MOST = { low: 24, medium: 120, high: 240 } as const;
const LIFE_S: Record<PrintKind, number> = { snow: 150, soil: 80, mud: 110 };
/** Falling snow covers them and rain washes them out: this share of their time is left. */
const LIFE_IN_RAIN = 0.35;
/** Feet farther than this from the drawn ground stand on a roof, a ladder or a stair, m. */
const ON_GROUND_M = 0.25;
/** The adult body the size of the print was made for, m. */
const ADULT_M = 1.6;
const FEET = [0, 1] as const;

export function createFootprints(s: Session): (dt: number) => void {
  const marks = createFootprintMarks(s.scene, MOST[s.quality.get()]);
  s.onDispose(marks.dispose);
  const tread = createTread();
  const sole: Sole = { x: 0, y: 0, z: 0, yaw: 0, lift: 0 };
  let winter = seasonNow.winter;

  const kindUnder = (): PrintKind | null => {
    const { x, y, z } = sole;
    const ground = s.surfaceIndex.heightAt(x, z);
    if (ground === null || Math.abs(ground - y) > ON_GROUND_M) return null;
    const water = s.water?.surfaceAt(x, z) ?? null;
    if (iceAt(x, z) !== null || (water !== null && water > ground)) return null;
    return printKind({
      surface: s.surfaceIndex.kindAt?.(x, z) ?? null,
      paving: s.city?.kindAt(x, z) === GROUND_KIND.paving,
      winter: seasonNow.winter,
      wet: weatherNow.wet,
    });
  };

  return dt => {
    if (winter !== seasonNow.winter) {
      winter = seasonNow.winter;
      marks.clear();
    }
    marks.update(dt);
    if (!s.onFoot() || s.site || s.stage || s.rides?.riding()) return tread.reset();
    for (const foot of FEET) {
      const size = s.playerCamera.body.soleAt(foot, sole);
      if (size === null) return tread.reset();
      if (!tread.down(foot, sole.lift)) continue;
      const kind = kindUnder();
      if (!kind) continue;
      const lifeS = LIFE_S[kind] * (weatherNow.kind === 'rain' ? LIFE_IN_RAIN : 1);
      const { y } = sole;
      marks.add(sole, foot === 0 ? 1 : -1, size / ADULT_M, kind, lifeS, (x, z) => {
        const ground = s.surfaceIndex.heightAt(x, z);
        return ground !== null && Math.abs(ground - y) < ON_GROUND_M ? ground : y;
      });
    }
  };
}
