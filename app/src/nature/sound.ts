// Follow the listener along the bank. Birds, leaves and insects play in short pieces.
import { createAmbience } from '../audio/ambience';
import { listener, shelter } from '../audio/listener';
import { seasonMonth, seasonNow } from '../season/state';
import { wetAt } from '../app/wet';
import type { Session } from '../app/session';
import { weatherNow } from '../weather/state';
import { NATURE_LAYERS, natureMix, type NatureMix } from './mix';
import { waterDistance, WOOD_HALF_M } from './sense';
import { NATURE_VOICES } from './voices';

const PIECE_S = 1.5;
const LOOK_S = 0.3;
/** A day sounds like a morning for this long after it begins, s of play. */
const MORNING_S = 4 * 60;
/** A layer quieter than this is not drawn. */
const AUDIBLE = 0.02;

export function createNatureSound(s: Session) {
  const wet = wetAt(s);
  const frogs = createAmbience(s.audio, 'nature-frogs');
  const river = createAmbience(s.audio, 'nature-stream');
  s.onDispose(() => {
    frogs(0);
    river(0);
  });
  let untilPiece = 0;
  let untilLook = 0;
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
      untilLook -= dt;
      if (untilLook <= 0) {
        untilLook = Math.max(0, untilLook + LOOK_S);
        last = look();
      }
      // The audio clock keeps going even when the simulation caps a long frame.
      frogs(last?.levels.frogs ?? 0, last?.lowpassHz);
      river(last?.levels.stream ?? 0, last?.lowpassHz);
      if (untilPiece > 0) return;
      untilPiece = Math.max(0, untilPiece + PIECE_S);
      if (!last) return;
      const { levels, lowpassHz } = last;
      for (const layer of NATURE_LAYERS) {
        if (layer === 'stream' || layer === 'frogs' || levels[layer] < AUDIBLE) continue;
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
