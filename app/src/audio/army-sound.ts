import type { Unit } from '../army/engagement';
import type { Point } from '../police/route';
import type { AudioEngine } from './engine';
import { sampleFor, type Recording } from './samples';
import { noiseBurst, tone, type Voice } from './synth';

const VEHICLES = { tank: 'links', helicopter: 'rotor', carrier: 'carrier' };
const WEAPONS = { tank: 'armour', helicopter: 'aerial', carrier: 'burst', escort: 'burst' };
type Motor = Point & { speed: number };
const MIX_S = 0.075;
const LOAD_RETRY_S = 0.43;
type Ear = { at: Point; right: ArrayLike<number> | undefined; inside: boolean };
type Mix = { pan: number; gain: number; hz: number };
type Loop = {
  src: AudioBufferSourceNode;
  level: GainNode;
  pan: StereoPannerNode | null;
  filter: BiquadFilterNode;
};
const file = (name: string) => 'assets/defence/' + name + '.wav';

export function spatial(from: Point, ear: Ear): Mix {
  const { at, right, inside } = ear;
  const x = from.x - at.x,
    z = from.z - at.z;
  const far = Math.hypot(x, z);
  const side = right ? (x * right[0]! + z * right[2]!) / Math.max(1, far) : 0;
  return {
    pan: Math.max(-0.88, Math.min(0.88, side)),
    gain: (inside ? 0.65 : 1) / (1 + far / 46),
    hz: inside ? 2010 : 13200 / (1 + far / 151),
  };
}

function path({ ctx, out }: Voice, mix: Mix) {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = mix.hz;
  const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
  if (pan) {
    pan.pan.value = mix.pan;
    filter.connect(pan).connect(out);
  } else filter.connect(out);
  return { pan, filter };
}

function engine(audio: AudioEngine, unit: keyof typeof VEHICLES) {
  let clip: Recording | undefined;
  let playing: Loop | null = null;
  let retry = 0;
  function stop() {
    if (!playing) return;
    const now = playing.src.context.currentTime;
    playing.level.gain.setTargetAtTime(0, now, 0.023);
    playing.src.stop(now + 0.12);
    playing = null;
  }
  function start(mix: Mix, rate: number) {
    audio.play({ sound: 'army-' + unit, gain: unit === 'helicopter' ? 0.38 : 0.29 }, voice => {
      const { ctx, t } = voice;
      clip = sampleFor(audio, ctx, file(VEHICLES[unit]));
      if (!clip.buffer) return;
      const src = ctx.createBufferSource();
      const level = ctx.createGain();
      level.gain.value = 0;
      const { pan, filter } = path(voice, mix);
      src.buffer = clip.buffer;
      src.loop = true;
      src.playbackRate.value = rate;
      level.gain.setTargetAtTime(mix.gain, t, MIX_S);
      src.connect(level).connect(filter);
      src.start(t);
      playing = { src, level, pan, filter };
    });
  }
  return {
    stop,
    update(dt: number, from: Point | null, ear: Ear, rate: number) {
      if (!from || audio.muted || audio.volume === 0) return stop();
      if (clip && !clip.buffer) return;
      const mix = spatial(from, ear);
      if (!playing) {
        if (!clip && (retry -= dt) > 0) return;
        retry = LOAD_RETRY_S;
        return start(mix, rate);
      }
      const { src, level, filter, pan } = playing;
      const now = src.context.currentTime;
      src.playbackRate.setTargetAtTime(rate, now, MIX_S);
      level.gain.setTargetAtTime(mix.gain, now, MIX_S);
      filter.frequency.setTargetAtTime(mix.hz, now, MIX_S);
      pan?.pan.setTargetAtTime(mix.pan, now, MIX_S);
    },
  };
}

export function armySound(audio: AudioEngine) {
  // Share one voice between wheeled units. Cross the street with the closest one.
  const carrier = engine(audio, 'carrier');
  const tank = engine(audio, 'tank'),
    air = engine(audio, 'helicopter');
  return {
    stop() {
      carrier.stop();
      tank.stop();
      air.stop();
    },
    update(dt: number, ground: Motor | null, flight: Point | null, truck: Motor | null, ear: Ear) {
      carrier.update(dt, truck, ear, 0.765 + Math.abs(truck?.speed ?? 0) * 0.021);
      tank.update(dt, ground, ear, 0.68 + (ground?.speed ?? 0) * 0.041);
      air.update(dt, flight, ear, 1);
    },
    warn(unit: Unit) {
      if (audio.muted || audio.volume === 0) return;
      audio.play({ sound: 'army-warning', gain: 0.24 }, v => {
        sampleFor(audio, v.ctx, file(WEAPONS[unit]));
        for (const at of [0, 0.13])
          tone(v, { at, fromHz: 754, toHz: 1022, seconds: 0.101, gain: 0.31 });
      });
    },
    fire(unit: Unit, from: Point, ear: Ear) {
      if (audio.muted || audio.volume === 0) return;
      const mix = spatial(from, ear);
      audio.play({ sound: 'army-' + WEAPONS[unit], gain: mix.gain * 0.91 }, voice => {
        const { ctx, t } = voice;
        const { filter } = path(voice, mix);
        const { buffer } = sampleFor(audio, ctx, file(WEAPONS[unit]));
        if (buffer) {
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.connect(filter);
          src.start(t);
          return;
        }
        const effect = { ...voice, out: filter };
        const heavy = unit === 'tank';
        for (const at of heavy ? [0] : [0, 0.098, 0.19]) {
          noiseBurst(effect, {
            at,
            filter: 'lowpass',
            fromHz: 8300,
            toHz: 322,
            seconds: heavy ? 0.68 : 0.156,
            gain: 0.65,
          });
          tone(effect, {
            at,
            fromHz: heavy ? 113 : 172,
            toHz: 48,
            seconds: heavy ? 0.52 : 0.11,
            gain: 0.423,
          });
        }
      });
    },
    land(at: Point, ear: Ear) {
      if (audio.muted || audio.volume === 0) return;
      const mix = spatial(at, ear);
      audio.play({ sound: 'army-impact', gain: mix.gain * 0.44 }, voice => {
        const effect = { ...voice, out: path(voice, mix).filter };
        noiseBurst(effect, {
          filter: 'lowpass',
          fromHz: 2010,
          toHz: 278,
          seconds: 0.433,
          gain: 0.83,
        });
        tone(effect, { fromHz: 94, toHz: 38, seconds: 0.326, gain: 0.41 });
      });
    },
  };
}
