import type { AudioEngine } from '../audio/engine';
import type { MatchInfo } from '../game/football';
import { SECOND } from '../game/football';
import { standsSound } from './stadium-crowd-sound';

export function footballAudio(audio: AudioEngine, info: MatchInfo) {
  const stands = standsSound(audio, 'football-stands');
  let previous = -1,
    lastTalk = -10000,
    live = false;
  let talking: AudioBufferSourceNode | undefined;
  const path = (i: number) => `/football/talk-${i}.mp3`;
  const calls = new Map<number, number>([
    [12, 0],
    [85, 1],
    [30218, 10],
    [SECOND + 2, 9],
    [61275, 11],
  ]);
  info.shots.forEach(({ frame, row, goal }, i) => {
    calls.set(frame - 51, goal ? 3 : [12, 13, info.players[row]!.team ? 3 : 2][i % 3]!);
    calls.set(frame + 6, goal ? 6 : [4, 5, 14, 15][i % 4]!);
    if (goal) calls.set(frame + 55, 7);
  });
  function say(id: number, now: number, volume: number) {
    const buffer = audio.sample(path(id));
    if (!buffer || (id !== 6 && id !== 8 && now - lastTalk < 4100)) return;
    talking?.stop();
    lastTalk = now;
    audio.play({ sound: 'football-comment', gain: volume * 0.76 }, ({ ctx, out }) => {
      talking = ctx.createBufferSource();
      talking.buffer = buffer;
      talking.connect(out);
      talking.start();
    });
  }
  return {
    frame(now: number, frame: number, distance: number, roar: boolean, cut: boolean) {
      if (!audio.running || audio.muted || audio.worldMuted || distance >= 123) return;
      const gain = Math.min(1, (123 - distance) / 65);
      if (!live) {
        live = true;
        for (let i = 0; i < 16; i++) audio.sample(path(i));
      }
      stands(now, gain, roar);
      const f = Math.floor(frame);
      if (cut && (previous > f || f - previous > 25)) say(8, now, gain);
      else if (f >= previous && f - previous <= 25)
        for (let k = previous + 1; k <= f; k++) {
          const id = calls.get(k);
          if (id !== undefined) say(id, now, gain);
        }
      previous = f;
    },
    dispose() {
      talking?.stop();
    },
  };
}
