// Paints the boards of map/signs/signs.json on sheets of 1024 x 1024 and writes their places back:
//   bun sign_sheets.ts <world/cities/kamianets> <folder with the fonts>
// Fonts (SIL Open Font License, github.com/google/fonts): lobster, ptserif, russo, oswald, montserrat,
// comfortaa, rubik, philosopher .ttf. The painted sheets are committed, so a map build needs neither
// the fonts nor Chrome. Every emblem is drawn for this game; no logo of a real company is copied.
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [world, fonts] = process.argv.slice(2);
if (!world || !fonts) throw new Error('usage: bun sign_sheets.ts <world> <fonts>');
const { chromium } = await import(join(import.meta.dir, '../../../../app/node_modules/playwright-core/index.mjs'));

const EMBLEMS: Record<string, string> = {
  basket: 'M5 25H59L53 54H11Z M16 25L27 7 M48 25L37 7 M22 33V46 M32 33V46 M42 33V46',
  bag: 'M10 21H54L58 57H6Z M21 29V17a11 11 0 0 1 22 0V29',
  phone: 'M19 5H45V59H19Z M19 14H45 M19 48H45 M30 53h4',
  gem: 'M16 9H48L60 25L32 57L4 25Z M4 25H60 M22 25L32 57L42 25L32 9Z',
  hanger: 'M25 17a7 7 0 1 1 9 7q-2 0-2 6L5 46Q2 51 8 51H56Q62 51 59 46L32 30',
  shoe: 'M6 45Q13 39 20 18L33 15Q35 32 57 38L59 47Q37 55 6 51Z M33 24l-6 4 M39 30l-6 4',
  bottle: 'M26 5H38V19Q47 25 47 34V59H17V34Q17 25 26 19Z M17 37H47 M17 50H47',
  pipe: 'M6 14H28V22H22V44Q22 56 34 56Q46 56 46 42V30H58V44 M46 30h12 M50 22q5-6 0-12',
  scissors: 'M6 46a10 10 0 1 1 20 0a10 10 0 1 1-20 0 M38 46a10 10 0 1 1 20 0a10 10 0 1 1-20 0 M23 38l31-30 M41 38L10 8',
  plug: 'M22 6v13 M42 6v13 M13 19h38v8Q51 42 32 45Q13 42 13 27Z M32 45V59',
  lamp: 'M24 44C24 36 15 32 15 23a17 17 0 1 1 34 0c0 9-9 13-9 21Z M25 51h14 M29 58h6',
  sofa: 'M13 28V18Q13 10 21 10H43Q51 10 51 18V28 M6 29H18V39H46V29H58V50H6Z M13 50V56 M51 50V56',
  gift: 'M8 26H56V57H8Z M4 16H60V26H4Z M32 16V57 M32 16Q14 14 18 6Q26 2 32 16Q38 2 46 6Q50 14 32 16',
  wheel: 'M6 32a26 26 0 1 1 52 0a26 26 0 1 1-52 0 M23 32a9 9 0 1 1 18 0a9 9 0 1 1-18 0 M32 6V23 M32 41V58 M6 32H23 M41 32H58',
  bicycle: 'M3 43a12 12 0 1 1 24 0a12 12 0 1 1-24 0 M37 43a12 12 0 1 1 24 0a12 12 0 1 1-24 0 M15 43L24 22H42L30 43H15 M24 22L30 43 M49 43L40 13H48 M19 16H28',
  pencil: 'M8 55L13 37L46 4L59 17L26 50Z M13 37L26 50 M41 9L54 22',
  drop: 'M32 5Q52 30 52 41a20 18 0 0 1-40 0Q12 30 32 5Z M22 42q2 9 10 10',
  bread: 'M8 27Q6 12 22 12H44Q60 14 56 28L52 32V54H12V32Z M22 13l-4 12 M34 13l-4 12 M46 14l-4 11',
  cake: 'M8 56H56V38Q32 28 8 38Z M8 46q6 6 12 0q6 6 12 0q6 6 12 0q6 6 12 0 M32 32V18 M32 5q-7 8 0 11q7-3 0-11',
  wrench: 'M38 32L16 55Q7 61 5 50L28 26Q26 6 46 6L36 17L46 27L57 15Q59 35 38 32Z',
  glasses: 'M4 32a12 12 0 1 1 24 0a12 12 0 1 1-24 0 M36 32a12 12 0 1 1 24 0a12 12 0 1 1-24 0 M28 31q4-5 8 0 M5 27l6-12h5 M59 27l-6-12h-5',
  coins: 'M6 22a16 8 0 1 1 32 0a16 8 0 1 1-32 0 M6 22V46a16 8 0 0 0 32 0V22 M6 34a16 8 0 0 0 32 0 M44 26a10 8 0 0 1 14 7V48a10 8 0 0 1-14 7',
  tent: 'M32 8L4 55H60Z M32 8V24L20 55 M32 24L44 55',
  pot: 'M9 25H55V46Q55 56 45 56H19Q9 56 9 46Z M3 30H9 M55 30H61 M12 18H52 M32 18V11',
  compass: 'M7 32a25 25 0 1 1 50 0a25 25 0 1 1-50 0 M44 19L37 37L20 45L27 27Z',
  paper: 'M8 9H48V56H14Q8 56 8 50Z M48 22H57V50Q57 56 50 56 M16 19H40 M16 29H40 M16 38H40 M16 47H30',
  cheese: 'M4 34L46 12Q58 20 60 34V54H4Z M4 34H60 M16 45h.1 M30 47a4 4 0 1 1 8 0 M48 42h.1',
  target: 'M10 32a22 22 0 1 1 44 0a22 22 0 1 1-44 0 M32 3V24 M32 40V61 M3 32H24 M40 32H61',
  note: 'M22 48V12L52 6V42 M6 49a8 7 0 1 1 16 0a8 7 0 1 1-16 0 M36 43a8 7 0 1 1 16 0a8 7 0 1 1-16 0 M22 22L52 16',
  flower: 'M31 43Q4 34 10 9Q29 14 32 31Q34 14 54 9Q59 34 31 43V59 M31 58Q12 58 7 44Q19 43 31 58',
  book: 'M5 13q14-3 27 7q13-10 27-7v36q-14-2-27 6q-13-8-27-6Z M32 21v34 M13 24l11 3 M13 33l11 3 M41 27l11-3 M41 36l11-3',
  ticket: 'M5 16H59V26a6 6 0 0 0 0 12V48H5V38a6 6 0 0 0 0-12Z M40 18V46',
  cup: 'M8 20H46V38Q46 52 32 52H22Q8 52 8 38Z M46 25h5a7 7 0 0 1 0 16h-6 M4 58H50 M20 13q-4-5 0-10 M33 13q-4-5 0-10',
  fork: 'M18 4V60 M9 4V18Q9 27 18 27Q27 27 27 18V4 M46 60V4Q36 10 36 30Q36 36 46 36',
  mug: 'M12 18H42V58H12Z M42 25h6q8 0 8 8v8q0 8-8 8h-6 M22 28V48 M32 28V48 M12 18q-4-10 8-10q7-7 14 0q12 0 8 10',
  pizza: 'M5 14Q32 2 59 14L32 60Z M10 22Q32 12 54 22 M25 31h.1 M39 31h.1 M32 44h.1',
  burger: 'M7 26Q8 8 32 8Q56 8 57 26Z M5 35q7 5 13.5 0q7 5 13.5 0q7 5 13.5 0q7 5 13.5 0 M7 44H57Q57 56 47 56H17Q7 56 7 44Z',
  cross: 'M23 6H41V23H58V41H41V58H23V41H6V23H23Z',
  bank: 'M5 22L32 6L59 22Z M12 29V48 M25 29V48 M39 29V48 M52 29V48 M5 56H59',
  parcel: 'M5 19L32 6L59 19V47L32 60L5 47Z M5 19L32 32L59 19 M32 32V60 M18 12.5L46 26V36',
  envelope: 'M5 13H59V51H5Z M5 14L32 36L59 14',
  bed: 'M5 12V54 M5 44H59V54 M59 44V34Q59 28 53 28H28V44 M11 34a6 6 0 1 1 12 0a6 6 0 1 1-12 0',
  tooth: 'M32 13Q21 3 12 11Q5 20 12 34Q14 58 20 58Q25 58 26 46Q28 38 32 38Q36 38 38 46Q39 58 44 58Q50 58 52 34Q59 20 52 11Q43 3 32 13Z',
  heart: 'M32 57Q4 38 6 21Q10 6 22 8Q30 10 32 19Q34 10 42 8Q54 6 58 21Q60 38 32 57Z M10 32H24L29 21L36 42L41 32H54',
  film: 'M5 12H59V52H5Z M5 22H59 M5 42H59 M16 12V22 M32 12V22 M48 12V22 M16 42V52 M32 42V52 M48 42V52',
  mask: 'M10 8Q32 16 54 8V30Q52 52 32 58Q12 52 10 30Z M18 25q5-6 10 0 M36 25q5-6 10 0 M20 38q12 13 24 0',
  scales: 'M32 6V56 M18 57H46 M10 14H54 M12 14L4 37H20Z M52 14L44 37H60Z M4 37q8 9 16 0 M44 37q8 9 16 0',
  flame: 'M32 4Q36 18 46 27Q54 37 50 46Q44 60 32 60Q18 60 14 46Q12 36 20 28Q22 34 26 36Q24 18 32 4Z',
  shield: 'M32 5L55 13V31Q54 50 32 59Q10 50 9 31V13Z M22 31l8 9l13-17',
  hall: 'M6 58H58V32H6Z M20 32V20H44V32 M32 20V4H46V12H32 M27 58V45H37V58 M14 41V47 M50 41V47',
  people: 'M12 11a5 5 0 1 1 10 0a5 5 0 1 1-10 0 M9 22H25V40H21V58H13V40H9Z M32 6V58 M42 11a5 5 0 1 1 10 0a5 5 0 1 1-10 0 M47 21L57 42H51V58H43V42H37Z',
  cap: 'M3 24L32 11L61 24L32 37Z M15 30V46Q32 57 49 46V30 M57 26V44',
  blocks: 'M5 33H30V58H5Z M34 33H59V58H34Z M19 5H45V29H19Z',
  vase: 'M22 5H42 M25 5Q27 16 18 24Q10 34 18 46L24 58H40L46 46Q54 34 46 24Q37 16 39 5 M15 31H49 M15 40H49',
  info: 'M7 32a25 25 0 1 1 50 0a25 25 0 1 1-50 0 M32 29V46 M32 19h.1',
  steam: 'M8 46H56V58H8Z M18 38q-7-8 0-15t0-15 M32 38q-7-8 0-15t0-15 M46 38q-7-8 0-15t0-15',
  screen: 'M5 9H59V44H5Z M24 56H40 M32 44V56',
  case: 'M6 19H58V53H6Z M22 19V10H42V19 M6 33H58 M32 30V37',
  leaf: 'M12 50Q4 14 56 8Q58 54 18 50 M7 58Q20 34 40 23',
};
const file = join(world, 'map/signs/signs.json');
const list = JSON.parse(readFileSync(file, 'utf8')) as { signs: Record<string, any>[] };
const faces: Record<string, [string, string]> = {
  lobster: ['lobster', '400'], ptserif: ['ptserif', '700'], russo: ['russo', '400'], oswald: ['oswald', '600'],
  montserrat: ['montserrat', '800'], comfortaa: ['comfortaa', '700'], rubik: ['rubik', '800'], philosopher: ['philosopher', '700'],
};
const data = Object.fromEntries(Object.keys(faces).map(f => [f, readFileSync(join(fonts, `${f}.ttf`)).toString('base64')]));

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.goto('about:blank');
const out = await page.evaluate(
  async ({ signs: hung, emblems, faces, data }: any) => {
    // A branch of the post has a second board, across the pavement, with its number.
    const signs = [...hung, ...hung.filter((s: any) => s.office).map((s: any) => ({ ...s, text: `№ ${s.office}` }))];
    // The game keeps 24 pictures for a whole map and shows a wrong one past that (picture-layers.ts):
    // signs get 11 of them, and the rows are only as low as that needs.
    const SIDE = 1024, MOST = 11, GUTTER = 6;
    // A board is drawn H high and then scaled into its row.
    const H = 88;
    let ROWS = 12, CELL = 0, SCALE = 0, MARGIN = 0;
    const EMBLEM = 58, EDGE = 20, GAP = 16;
    for (const [name, [family, weight]] of Object.entries<any>(faces)) {
      const face = new FontFace(family, `url(data:font/ttf;base64,${data[name]})`, { weight: family === name && +weight > 500 ? '100 900' : 'normal' });
      document.fonts.add(await face.load());
    }
    const test = new OffscreenCanvas(8, 8).getContext('2d')!;
    const font = (s: any, px: number) => `${faces[s.face][1]} ${px}px ${faces[s.face][0]}`;
    // The same words in the same colours are one board, however many shops hang it out.
    const boards = new Map<string, any>();
    for (const s of signs) {
      const key = JSON.stringify([s.text, s.face, s.emblem, s.board, s.ink, s.trim]);
      if (!boards.has(key)) {
        let px = 64;
        test.font = font(s, px);
        let m = test.measureText(s.text);
        const tall = () => m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
        const fit = Math.min(1.25, 54 / tall());
        const natural = m.width * fit;
        const most = 640 - EDGE * 2 - EMBLEM - GAP;
        const squeeze = Math.min(1, most / natural);
        const width = Math.round(Math.max(270, natural * squeeze + EDGE * 2 + EMBLEM + GAP));
        boards.set(key, { ...s, px: px * fit, squeeze: Math.max(squeeze, 0.8), shrink: Math.min(1, squeeze / 0.8), width });
      }
      s.key = key;
    }
    let sheets: { rows: number[] }[] = [];
    for (; ; ROWS++) {
      CELL = Math.floor(SIDE / ROWS); SCALE = (CELL - 2 * GUTTER) / H; MARGIN = GUTTER / SCALE;
      sheets = [];
      for (const b of [...boards.values()].sort((p, q) => q.width - p.width || (p.text < q.text ? -1 : 1))) {
        b.wide = Math.round(b.width * SCALE);
        const need = b.wide + 2 * GUTTER;
        let at: [number, number] | undefined;
        sheets.forEach((sheet, n) => { if (!at) { const r = sheet.rows.findIndex(x => x + need <= SIDE); if (r >= 0) at = [n, r]; } });
        if (!at) { sheets.push({ rows: Array(ROWS).fill(0) }); at = [sheets.length - 1, 0]; }
        const [n, r] = at;
        b.sheet = n; b.x = sheets[n]!.rows[r]! + GUTTER; b.y = r * CELL + GUTTER;
        sheets[n]!.rows[r]! += need;
      }
      if (sheets.length <= MOST) break;
    }
    const images: string[] = [];
    for (let n = 0; n < sheets.length; n++) {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIDE;
      const c = canvas.getContext('2d')!; c.fillStyle = '#3a3a3a'; c.fillRect(0, 0, SIDE, SIDE);
      for (const b of boards.values()) {
        if (b.sheet !== n) continue;
        const W = b.width;
        c.save(); c.beginPath(); c.rect(b.x - GUTTER, b.y - GUTTER, b.wide + 2 * GUTTER, CELL); c.clip(); c.translate(b.x, b.y); c.scale(b.wide / W, SCALE);
        // The ground runs past the board: a mip never shows the neighbour.
        c.fillStyle = b.board; c.fillRect(-MARGIN, -MARGIN, W + 2 * MARGIN, H + 2 * MARGIN);
        const shape = (b.text.length + b.emblem.length) % 3;
        c.fillStyle = c.strokeStyle = b.trim;
        if (shape === 0) { c.lineWidth = 2.5; c.strokeRect(5.5, 5.5, W - 11, H - 11); }
        else if (shape === 1) c.fillRect(0, H - 9, W, 5);
        else c.fillRect(EDGE + EMBLEM + GAP / 2 - 1, 16, 2.5, H - 32);
        c.save(); c.translate(EDGE - 4, (H - EMBLEM) / 2); c.scale(EMBLEM / 64, EMBLEM / 64);
        c.lineJoin = c.lineCap = 'round'; c.lineWidth = 4.4; c.stroke(new Path2D(emblems[b.emblem])); c.restore();
        c.font = font(b, b.px * b.shrink); c.textAlign = 'center';
        const m = c.measureText(b.text), up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent;
        const left = EDGE + EMBLEM + GAP * (shape === 2 ? 1 : 0.6);
        c.translate((left + W - EDGE * 0.7) / 2, H / 2 + (up - down) / 2 - (shape === 1 ? 3 : 0)); c.scale(b.squeeze, 1);
        c.fillStyle = '#00000050'; c.fillText(b.text, 1.5, 2); c.fillStyle = b.ink; c.fillText(b.text, 0, 0);
        c.restore();
        c.save(); c.translate(b.x, b.y); c.scale(b.wide / W, SCALE);
        const finish = c.createLinearGradient(0, 0, 0, H);
        for (const [at, colour] of [[0, '#fff9d590'], [0.03, '#16151790'], [0.09, '#16151718'], [0.3, '#ffffff0c'], [0.94, '#00000000'], [1, '#00000080']] as const) finish.addColorStop(at, colour);
        c.fillStyle = finish; c.fillRect(0, 0, W, H); c.restore();
      }
      images.push(canvas.toDataURL('image/png').split(',')[1]!);
    }
    const places = signs.map((s: any) => { const b = boards.get(s.key); return { sheet: b.sheet, box: [b.x, b.y, b.wide, CELL - 2 * GUTTER] }; });
    return { images, places, boards: boards.size, rows: ROWS };
  },
  { signs: list.signs, emblems: EMBLEMS, faces, data },
);
await browser.close();
const folder = join(world, 'map/signs');
for (const old of readdirSync(folder)) if (/^sheet-\d+\.png$/.test(old)) rmSync(join(folder, old));
out.images.forEach((image: string, n: number) => writeFileSync(join(folder, `sheet-${n}.png`), Buffer.from(image, 'base64')));
list.signs.forEach((sign, n) => Object.assign(sign, out.places[n]));
list.signs.filter(sign => sign.office).forEach((sign, n) => Object.assign(sign, { across: out.places[list.signs.length + n] }));
writeFileSync(file, `{"signs": [\n${list.signs.map(s => ` ${JSON.stringify(s)}`).join(',\n')}\n]}\n`);
console.log(`${out.boards} boards on ${out.images.length} sheets, ${out.rows} rows in each`);
