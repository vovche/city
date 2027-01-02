import type { StadiumBuild } from './stadium-build';
import { paintAds, SHINE, signSheet, type Ad } from './stadium-sheet';
import { minute, SECOND } from '../game/football';

const ADS: Ad[] = [
  ['#112858', '#ffd555', 'БОРЩ   /   90 хв без підзарядки'],
  ['#ffb936', '#172134', 'ПАСУЙ, БО МАМА ДИВИТЬСЯ'],
  ['#6d35ae', '#ffffff', 'ВАР у хаті • кіт усе бачив'],
  ['#0c6861', '#fff9cc', 'ОХТИРКА   •   тут свої'],
  ['#e74d33', '#ffffff', 'КВАС   /   без офсайду'],
  ['#1c2740', '#79e7ef', 'ПІНГ 0 мс   •   на лавці'],
];
export function stadiumSigns(build: StadiumBuild) {
  const { mesh, board, half, wide, height } = build;
  const ads = signSheet(mesh, 'boards', 768, SHINE.paint);
  paintAds(ads.ctx, ADS);
  let n = 0;
  for (const side of [-1, 1]) {
    const z = side * (wide + 2.1);
    for (let i = -5; i <= 5; i++) {
      if (!i) continue;
      const x = i * 6.96;
      ads.quad(x, height(x, z), z, side * 3.45, 0, 0.96, n++ % ADS.length, ADS.length);
    }
    const x = side * (half + 3.3);
    for (const j of [-2, -1, 1, 2]) {
      const z = j * 7.25 + Math.sign(j) * 1.6;
      ads.quad(x, height(x, z), z, 0, -side * 3.56, 0.96, n++ % ADS.length, ADS.length);
    }
  }
  ads.finish();
  const screen = signSheet(mesh, 'scoreboard', 384, SHINE.screen);
  screen.quad(board - 0.02, 3.65, 0, 0, -8, 5.7);
  screen.finish();
  let previous = '';
  return (frame: number, label: string, goal: boolean) => {
    const time = minute(frame),
      key = time + label + goal;
    if (previous === key) return;
    previous = key;
    const c = screen.ctx;
    c.textAlign = 'center';
    c.fillStyle = '#091829';
    c.fillRect(0, 0, 1024, 384);
    const text = (str: string, x: number, y: number, size: number, color: string) => {
      c.fillStyle = color;
      c.font = `bold ${size}px sans-serif`;
      c.fillText(str, x, y, 970);
    };
    c.fillStyle = '#ff8123';
    c.fillRect(38, 117, 260, 10);
    c.fillStyle = '#c59aff';
    c.fillRect(726, 117, 260, 10);
    text('А-ЛІГА   /   21.12.2024   •   МОРТОН-БЕЙ', 512, 59, 40, '#90bddc');
    text('БРІСБЕН', 168, 215, 51, '#ff983e');
    text('ПЕРТ', 856, 215, 54, '#e0cffc');
    text(goal ? '0:1' : '0:0', 512, 234, 158, '#fff5c1');
    text(label || `${frame >= SECOND ? 'II' : 'I'} ТАЙМ    ${time}`, 512, 340, 67, '#70eac9');
    screen.texture.update();
  };
}
