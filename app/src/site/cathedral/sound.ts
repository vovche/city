import type { Session } from '../../app/session';
import { createAmbience, type AmbienceOutput } from '../../audio/ambience';
import { listener, shelter } from '../../audio/listener';
import type { Voice } from '../../audio/synth';
import { bellMix, createPealClock, strikeAt } from './belfry';

const STEP_M = 1.05;
const STEP_S = 1.5;
const STEP_COUNT = 4;
const STEP_GAIN = 0.2;
const STEP_RATE_VARIATION = 0.03;
const FADE_S = 0.065;
const TAIL_S = 6 * FADE_S;
const FOLLOW_S = 0.08;

/** The echo belongs to the footfall. Pressing against a pier makes no sound. */
function createNave(audio: AmbienceOutput) {
  const room = createAmbience(audio, 'cathedral-interior');
  let steps: AudioBuffer | undefined;
  let previous: { x: number; z: number } | null = null;
  let travelledM = 0;
  let next = 0;
  const echoes = new Set<() => void>();
  return (at: { x: number; z: number } | null) => {
    if (!at) {
      if (previous) {
        room(0);
        for (const fade of echoes) fade();
        echoes.clear();
        previous = null;
      }
      return;
    }
    room(1);
    steps ??= audio.sample('/assets/effects/cathedral-steps.mp3');
    const moveM = previous ? Math.hypot(at.x - previous.x, at.z - previous.z) : Infinity;
    previous = { x: at.x, z: at.z };
    if (moveM > STEP_M) {
      // First placement or a jump across the plan.
      travelledM = STEP_M / 2;
      return;
    }
    travelledM += moveM;
    if (travelledM < STEP_M) return;
    travelledM -= STEP_M;
    if (!steps) return;
    const buffer = steps;
    audio.play({ sound: 'cathedral-step', gain: STEP_GAIN }, ({ ctx, out, t }) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = 1 + (2 * Math.random() - 1) * STEP_RATE_VARIATION;
      const level = ctx.createGain();
      source.connect(level).connect(out);
      const fade = () => {
        if (ctx.state === 'closed') return;
        level.gain.setTargetAtTime(0, ctx.currentTime, FADE_S);
        source.stop(ctx.currentTime + TAIL_S);
      };
      source.onended = () => echoes.delete(fade);
      source.start(t, next * STEP_S, STEP_S);
      echoes.add(fade);
      next = (next + 1) % STEP_COUNT;
    });
  };
}

type Mix = NonNullable<ReturnType<typeof bellMix>>;

/** Keep each bronze tail in the direction of the tower as the camera turns. */
function toll({ ctx, out, t }: Voice, buffer: AudioBuffer, initial: Mix) {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const air = ctx.createBiquadFilter();
  air.type = 'lowpass';
  air.frequency.value = initial.lowpassHz;
  air.Q.value = -3;
  const pan = ctx.createStereoPanner();
  pan.pan.value = initial.pan;
  const level = ctx.createGain();
  source.connect(air).connect(pan).connect(level).connect(out);
  source.start(t);
  let refresh = t + FOLLOW_S;
  return (mix: Mix | null): boolean => {
    const now = ctx.currentTime;
    if (ctx.state === 'closed' || now >= t + buffer.duration) return false;
    if (!mix) {
      level.gain.setTargetAtTime(0, now, FADE_S);
      source.stop(now + TAIL_S);
      return false;
    }
    if (now >= refresh) {
      level.gain.setTargetAtTime(mix.gain / initial.gain, now, FADE_S);
      air.frequency.setTargetAtTime(mix.lowpassHz, now, FADE_S);
      pan.pan.setTargetAtTime(mix.pan, now, FADE_S);
      refresh = now + FOLLOW_S;
    }
    return true;
  };
}

export function createCathedralSound(s: Session) {
  const nave = createNave(s.audio);
  const clock = createPealClock();
  const ringing = new Set<ReturnType<typeof toll>>();
  let lastStrikeMs = -Infinity;
  const follow = (mix: Mix | null) => {
    for (const tail of ringing) if (!tail(mix)) ringing.delete(tail);
  };
  const silence = () => {
    nave(null);
    follow(null);
  };
  s.onDispose(silence);

  const update = (nowMs = Date.now()) => {
    if (s.editor || s.params.mode === 'build' || s.audio.muted || s.audio.volume === 0)
      return silence();
    nave(s.cathedral && s.site === s.cathedral ? s.current : null);
    const peal = clock(nowMs);
    if (!peal && !ringing.size) return;
    const at = listener(s);
    const mix = at && bellMix(at, shelter(s), s.scene.activeCamera?.getWorldMatrix().m);
    follow(mix);
    if (!mix || !peal) return;
    const buffer = s.audio.sample('/assets/effects/belfry.mp3');
    if (!buffer) return;
    const strikeMs = strikeAt(peal, nowMs, mix.delayS);
    if (strikeMs === null || strikeMs <= lastStrikeMs) return;
    lastStrikeMs = strikeMs;
    s.audio.play({ sound: 'cathedral-bell', gain: mix.gain }, voice => {
      ringing.add(toll(voice, buffer, mix));
    });
  };
  return { update, silence };
}
