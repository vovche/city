import type { AudioEngine } from '../../src/audio/engine';

export function output() {
  const loads: string[] = [];
  const sounds: string[] = [];
  const param = () => ({
    value: 0,
    cancelScheduledValues() {},
    setTargetAtTime(value: number, at: number) {
      if (at <= ctx.currentTime) this.value = value;
    },
  });
  const gains: ReturnType<typeof param>[] = [];
  const cuts: ReturnType<typeof param>[] = [];
  const connect = (to: unknown) => to;
  const sources: {
    loop: boolean;
    loopStart: number;
    loopEnd: number;
    stopAt: number;
    offset: number;
    length: number;
  }[] = [];
  const ctx = {
    currentTime: 0,
    state: 'running',
    createStereoPanner: () => ({ connect, pan: param() }),
    createBufferSource() {
      const source = {
        connect,
        playbackRate: param(),
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        stopAt: 0,
        offset: 0,
        length: 0,
        start(_time: number, offset = 0, length = 0) {
          this.offset = offset;
          this.length = length;
          sources.push(this);
        },
        stop(time: number) {
          this.stopAt = time;
        },
      };
      return source;
    },
    createBiquadFilter() {
      const frequency = param();
      cuts.push(frequency);
      return { connect, frequency, Q: param() };
    },
    createGain() {
      const gain = param();
      gains.push(gain);
      return { connect, gain };
    },
  };
  let ready = true;
  const audio: Pick<AudioEngine, 'play' | 'sample'> & { muted: boolean; volume: number } = {
    muted: false,
    volume: 1,
    sample(url: string) {
      loads.push(url);
      return ready ? ({ duration: 32 } as AudioBuffer) : undefined;
    },
    play({ sound }, render) {
      sounds.push(sound);
      if (sound === 'nature-nightingales') return true;
      render?.({
        ctx: ctx as unknown as AudioContext,
        out: {} as AudioNode,
        noise: {} as AudioBuffer,
        t: ctx.currentTime,
      });
      return true;
    },
  };
  return {
    audio,
    ctx,
    sources,
    sounds,
    gains,
    cuts,
    loads,
    ready: (value: boolean) => (ready = value),
  };
}
