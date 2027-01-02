// The boards with advertisements round the ice and the scoreboard of a hockey match.
import { RINK } from '../../game/hockey';
import type { StadiumBuild } from '../stadium-build';
import { paintAds, SHINE, signSheet, type Ad } from '../stadium-sheet';
import { BENCH, BOARD_M, ICE_Y } from './rink-shape';

const ADS: Ad[] = [
  ['#112858', '#ffd555', 'БОРЩ   /   гріє три періоди'],
  ['#f4f6f8', '#c8283a', 'ШАЙБУ! ШАЙБУ!'],
  ['#0c6861', '#fff9cc', 'ОХТИРКА   •   тут ковзають свої'],
  ['#e74d33', '#ffffff', 'ЧАЙ З ТЕРМОСА   /   без офсайду'],
  ['#1c2740', '#79e7ef', 'ПІНГ 0 мс   •   навіть на льоду'],
  ['#ffb936', '#172134', 'ШАПКУ ВДЯГНИ, БО МАМА БАЧИТЬ'],
];
export const TEAMS = [
  { name: 'Хуртовина', color: '#4b93ef' },
  { name: 'Снігурі', color: '#ff5a5f' },
] as const;
const PHASES: Record<string, string> = {
  start: 'РОЗМИНКА',
  foul: 'ВИЛУЧЕННЯ',
  goal: 'ГОЛ!',
  break: 'ПЕРЕРВА',
  end: 'МАТЧ ЗАВЕРШЕНО',
};

/** Half of a board, its height and how far it hangs before the wall, m. */
const AD = { half: 2.35, high: 0.6, off: 0.012 } as const;

export interface BoardState {
  score: readonly [number, number];
  period: number;
  text: string;
  /** A phase of the match, or the label of a replay. */
  kind: string;
  label: string;
  /** Players left on the ice, when a team is short. */
  skaters: readonly [number, number];
}

export function rinkSigns({ mesh, board }: StadiumBuild) {
  const ads = signSheet(mesh, 'rink-ads', 768, SHINE.paint);
  paintAds(ads.ctx, ADS);
  let n = 0;
  for (const side of [-1, 1])
    for (let i = -4; i <= 4; i++) {
      const x = i * 4.9;
      const z = side * (RINK.halfZ - AD.off);
      if (side > 0 && Math.abs(x) < BENCH.x + BENCH.half) continue;
      ads.quad(x, ICE_Y + (BOARD_M - AD.high) / 2 + 0.06, z, side * AD.half, 0, AD.high, n++ % ADS.length, ADS.length); // prettier-ignore
    }
  ads.finish();
  const screen = signSheet(mesh, 'rink-scoreboard', 384, SHINE.screen);
  screen.quad(board - 0.02, 3.65, 0, 0, -8, 5.7);
  screen.finish();
  let previous = '';
  const show = ({ score, period, text, kind, label, skaters }: BoardState): void => {
    const phase = label || PHASES[kind] || '';
    const key = [...score, period, text, phase, ...skaters].join();
    if (previous === key) return;
    previous = key;
    const c = screen.ctx;
    c.textAlign = 'center';
    c.fillStyle = '#091829';
    c.fillRect(0, 0, 1024, 384);
    const write = (str: string, x: number, y: number, size: number, color: string, wide = 970) => {
      c.fillStyle = color;
      c.font = `bold ${size}px sans-serif`;
      c.fillText(str, x, y, wide);
    };
    write('ХОКЕЙ НА «НАФТОВИКУ»', 512, 56, 40, '#90bddc');
    TEAMS.forEach(({ name, color }, team) => {
      const x = team ? 838 : 186;
      c.fillStyle = color;
      c.fillRect(x - 148, 84, 296, 9);
      write(name.toUpperCase(), x, 148, 46, color, 300);
      write(String(score[team]), x, 300, 160, '#fff5c1');
    });
    write(text, 512, 218, 104, '#ffe27a', 360);
    write(`${period}-й ПЕРІОД`, 512, 130, 44, '#cfe3f2', 360);
    if (skaters[0] !== skaters[1]) write(`${skaters[0]} на ${skaters[1]}`, 512, 292, 54, '#ff9a5c');
    write(phase, 512, 362, 50, '#70eac9');
    screen.texture.update();
  };
  return { show, ads: ads.material };
}
