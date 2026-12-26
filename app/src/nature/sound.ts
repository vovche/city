// Keeps the summer nature sounding in the running game: a few times a second it looks round the
// listener, and once a piece it draws the next piece of every audible layer.
import { seasonMonth, seasonNow } from '../season/state';
import { wetAt } from '../app/wet';
import type { Session } from '../app/session';
import { weatherNow } from '../weather/state';
import { NATURE_LAYERS, natureMix, type NatureMix, type Shelter } from './mix';
import { waterDistance, WOOD_HALF_M } from './sense';
import { NATURE_VOICES } from './voices';

const PIECE_S = 1.5;
/** A day sounds like a morning for this long after it begins, s of play. */
const MORNING_S = 4 * 60;
/** A layer quieter than this is not drawn. */
const AUDIBLE = 0.02;

function shelter(s: Session): Shelter {
  if (s.heliActive) return 'helicopter';
  if (s.driveActive) return 'car';
  return s.site ? 'indoor' : 'open';
}

function listener(s: Session): { x: number; y: number; z: number } | null {
  if (s.heliActive && s.helicopter) return s.helicopter.pose();
  if (s.driveActive && s.drive) return s.drive.pose();
  if (s.walk && s.current && !s.gliding) return s.current;
  return s.scene.activeCamera?.globalPosition ?? null;
}

export function createNatureSound(s: Session) {
  const wet = wetAt(s);
  let untilPiece = 0;
  let dayAge = 0;
  let last: (NatureMix & { waterM: number | null; trees: number }) | null = null;
  const probe = () => last;
  if (typeof window !== 'undefined') {
    const win = window as Window & { __nature?: () => typeof last };
    win.__nature = probe;
    s.onDispose(() => {
      if (win.__nature === probe) delete win.__nature;
    });
  }

  const look = (): typeof last => {
    const at = listener(s);
    if (!at || !s.collision) return null;
    const { x, y, z } = at;
    const ground = s.surfaceIndex.heightAt(x, z) ?? y;
    const waterM = waterDistance(wet, x, z);
    const trees = s.zp.treesInBox(
      x - WOOD_HALF_M,
      z - WOOD_HALF_M,
      x + WOOD_HALF_M,
      z + WOOD_HALF_M,
    ).length;
    const automated = typeof navigator !== 'undefined' && navigator.webdriver;
    const today = s.params.date
      ? Number(s.params.date.slice(0, 2))
      : automated
        ? seasonMonth('summer', 1)
        : new Date().getMonth() + 1;
    // The summer voices keep their months; a season chosen by hand stands for its own.
    const month = seasonNow.winter ? 1 : seasonMonth(seasonNow.choice, today);
    const mix = natureMix({
      month,
      time: s.params.time,
      morning: dayAge < MORNING_S,
      weather: weatherNow.kind,
      waterM,
      trees,
      heightM: Math.max(0, y - ground),
      shelter: shelter(s),
    });
    return { ...mix, waterM, trees };
  };

  return {
    update(dt: number): void {
      if (s.editor) return;
      dayAge = s.params.time === 'day' ? dayAge + dt : 0;
      untilPiece -= dt;
      if (untilPiece > 0) return;
      untilPiece = Math.max(0, untilPiece + PIECE_S);
      last = look();
      if (!last) return;
      const { levels, lowpassHz } = last;
      for (const layer of NATURE_LAYERS) {
        if (levels[layer] < AUDIBLE) continue;
        s.audio.play({ sound: `nature-${layer}`, gain: levels[layer] }, v => {
          const muffle = v.ctx.createBiquadFilter();
          muffle.type = 'lowpass';
          muffle.frequency.value = lowpassHz;
          muffle.connect(v.out);
          NATURE_VOICES[layer]({ ...v, out: muffle }, PIECE_S, Math.random);
        });
      }
    },
  };
}
