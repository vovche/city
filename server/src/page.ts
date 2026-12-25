// The page of the owner: `/stats`. One file without libraries; the key stays in the browser.
import { CELL_M, CELLS_ACROSS, CELLS_FROM_M } from '../../app/src/stats/packet';

const GAME = 'https://city.lyshenko.com';
/** The minimap picture of the town: its north-western corner and side, m (drive/city-places.ts). */
const MAP = { from: -15640, size: 31280 };

export const STATS_PAGE = `<!doctype html>
<html lang="uk">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Статистика · Місто-герой</title>
<style>
:root { color-scheme: light; --page: #f4f4f4; --surface: #fff; --text: #191919; --soft: #666; --line: #ddd; --series: #257de0; }
@media (prefers-color-scheme: dark) {
  :root { color-scheme: dark; --page: #101010; --surface: #191919; --text: #efefef; --soft: #9c9c9c; --line: #383838; --series: #338ced; }
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body { margin: 0 auto; max-width: 1100px; padding: 16px; background: var(--page); color: var(--text); font: 15px/1.45 system-ui, sans-serif; }
h1 { font-size: 22px; margin: 0; } h2 { font-size: 16px; margin: 0 0 12px; }
header, form { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 16px; }
header h1 { flex: 1; }
input, select, button { font: inherit; padding: 6px 10px; border: 1px solid var(--line); border-radius: 6px; background: var(--surface); color: inherit; }
.card { background: var(--surface); border: 1px solid var(--line); border-radius: 8px; padding: 16px; margin-bottom: 16px; }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 16px; }
.tiles .card { margin: 0; } .tiles b { display: block; font-size: 26px; font-weight: 600; } .soft { color: var(--soft); }
.days { display: flex; align-items: flex-end; gap: 2px; height: 160px; border-bottom: 1px solid var(--line); }
.days div { flex: 1; max-width: 40px; height: 100%; display: flex; align-items: flex-end; }
.days i { display: block; width: 100%; background: var(--series); border-radius: 4px 4px 0 0; }
.days div:hover i { opacity: .75; }
.long { max-height: 260px; overflow-y: auto; } .low { height: 90px; } .axis { display: flex; justify-content: space-between; color: var(--soft); font-size: 13px; }
.two .card { margin: 0; } .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; }
table { width: 100%; border-collapse: collapse; } th { text-align: left; font-weight: 500; color: var(--soft); }
td, th { padding: 4px 8px 4px 0; border-bottom: 1px solid var(--line); } .n { text-align: right; font-variant-numeric: tabular-nums; }
a { color: var(--series); }
.map { position: relative; overflow: hidden; aspect-ratio: 1; background: #26382b; border-radius: 6px; touch-action: none; cursor: grab; }
.map div { position: absolute; inset: 0; transform-origin: 0 0; }
.map img, .map canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.map canvas { image-rendering: pixelated; }
#tip { min-height: 1.5em; margin: 8px 0 0; }
</style>
<header><h1>Статистика гри</h1>
<select id="range" aria-label="Проміжок"><option value="7">7 днів</option><option value="30" selected>30 днів</option><option value="90">90 днів</option><option value="1000">Увесь час</option></select></header>
<form id="login" hidden><label>Ключ <input id="key" type="password" autocomplete="current-password" required></label><button>Відкрити</button><span id="problem" class="soft" role="status"></span></form>
<main hidden>
<section class="tiles" id="tiles"></section>
<section class="card"><h2 id="days-title">Годин гри</h2><div class="days" id="days"></div><div class="axis" id="axis"></div><p id="day" class="soft"></p></section>
<section class="card"><h2>Де бувають гравці</h2><form><select id="mode" aria-label="Режим"></select><button type="button" id="town">Центр</button><button type="button" id="closer" aria-label="Наблизити">+</button><button type="button" id="farther" aria-label="Віддалити">−</button></form>
<div class="map" id="map"><div id="world"><img alt="Карта Охтирки" src="${GAME}/okhtyrka/minimap.jpg"><canvas id="heat" width="${CELLS_ACROSS}" height="${CELLS_ACROSS}"></canvas></div></div>
<p id="tip" class="soft">Світліше — більше часу. Карту можна рухати.</p></section>
<section class="card"><h2>Де застрягають</h2><table><thead><tr><th>Місце<th>Причина<th class="n">Разів</thead><tbody id="stuck"></tbody></table></section>
<div class="two">
<section class="card"><h2>Чи повертаються</h2><table id="returns"></table></section>
<section class="card"><h2>Перші кроки новачка</h2><table id="firsts"></table></section>
<section class="card"><h2>Чим користувались</h2><table id="used"></table></section>
<section class="card"><h2>Що було перед виходом</h2><table id="last"></table></section>
<section class="card"><h2>Звідки прийшли</h2><table id="from"></table></section>
<section class="card"><h2>О котрій грають</h2><div class="days low" id="hours"></div><div class="axis"><span>0</span><span>6</span><span>12</span><span>18</span><span>23</span></div><p id="hour" class="soft">За годинником гравця.</p></section>
<section class="card"><h2>Режими</h2><table id="modes"></table></section>
<section class="card"><h2>Що роблять</h2><table id="deeds"></table></section>
<section class="card"><h2>Помилки</h2><table id="errors"></table></section>
<section class="card"><h2>Пристрої та версії</h2><table id="devices"></table></section>
<section class="card"><h2>По днях</h2><div class="long" tabindex="0"><table id="table"></table></div></section>
</div>
</main>
<script>
'use strict';
const $ = id => document.getElementById(id);
const CELL = ${CELL_M}, ACROSS = ${CELLS_ACROSS}, FROM = ${CELLS_FROM_M}, MAP = ${JSON.stringify(MAP)}, GAME = '${GAME}';
const WORDS = { foot: 'Пішки', car: 'Авто', heli: 'Гелікоптер', boat: 'Човен', glider: 'Дельтаплан', site: 'У будівлях', ride: 'Велосипед, самокат', fly: 'Вільний політ',
  push: 'не може рушити', under: 'упав під карту', again: 'повторне відновлення', field: 'загруз у полі', pothole: 'вибоїна', tow: 'буксир', stuck: 'застрягання', calm: 'нічого особливого', direct: 'напряму', other: 'інше',
  arrest: 'арешт', wasted: 'WASTED', replay: 'реплей', emote: 'емоції', fight: 'бійка', map: 'перехід картою', bang: 'зіткнення авто', hit: 'збило авто', fall: 'падіння з висоти', jump: 'стрибок на авто', chase: 'погоня', drift: 'дрифт', 'heli-crash': 'аварія гелікоптера',
  shop: 'автомат з їжею', quiz: 'тест в школі', quest: 'завдання дня', look: 'зміна вигляду', script: 'помилка в коді', shader: 'помилка графіки', 'gpu-lost': 'відеокарта зникла', load: 'місто не завантажилось',
  touch: 'Телефон, планшет', desk: 'Комп’ютер', normal: 'звичайний вихід', crash: 'ймовірний збій' };
const word = name => Object.hasOwn(WORDS, name) ? WORDS[name] : name;
const number = (n, digits = 0) => n.toLocaleString('uk', { maximumFractionDigits: digits });
const percent = (a, b) => b ? number(100 * a / b) + ' %' : '—';
const time = s => s >= 3600 ? number(s / 3600, 1) + ' год' : number(s / 60, 1) + ' хв';
let report = null;

function make(tag, text, name) { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (name) e.className = name; return e; }
function rows(table, list, empty = 'Поки немає') {
  table.replaceChildren(...(list.length ? list : [[empty]]).map(cells => { const tr = make('tr'); cells.forEach((c, i) => { const td = make('td', undefined, i && i >= cells.length - (table.id === 'stuck' ? 1 : 2) ? 'n' : ''); td.append(c); tr.append(td); }); return tr; }));
}
const byPrefix = (all, prefix) => Object.entries(all).filter(([k]) => k.startsWith(prefix)).map(([k, n]) => [k.slice(prefix.length), n]).sort((a, b) => b[1] - a[1]);

function draw() {
  const all = {};
  for (const { counters } of report.periods) for (const [k, n] of Object.entries(counters)) all[k] = (all[k] || 0) + n;
  const get = k => all[k] || 0;
  const weight = get('fps-weight:touch') + get('fps-weight:desk');
  $('tiles').replaceChildren(...[
    [number(get('page:start') + get('page:drive') + get('page:fly') + get('page:build')), 'відкриттів сторінок'],
    [time(get('played')), 'зіграно'],
    [get('sessions') ? time(get('session-seconds') / get('sessions')) : '—', 'середній сеанс'],
    [percent(get('sessions-long'), get('sessions')), 'сеансів від 5 хв'],
    [percent(get('visit:back'), get('visit:new') + get('visit:back')), 'відкриттів повторні'],
    [get('loaded') ? number(get('load-seconds') / get('loaded'), 1) + ' с' : '—', 'завантаження'],
    [percent(get('never-loaded'), get('sessions')), 'не дочекались гри'],
    [weight ? number((get('fps:touch') + get('fps:desk')) / weight) : '—', 'кадрів за секунду'],
    [percent(get('end:crash'), get('sessions')), 'ймовірних збоїв'],
  ].map(([value, name]) => { const c = make('div', undefined, 'card'); c.append(make('b', value), make('span', name, 'soft')); return c; }));

  const most = Math.max(1, ...report.periods.map(p => p.counters.played || 0));
  $('days-title').textContent = 'Скільки грали, найбільше за день: ' + time(most === 1 ? 0 : most);
  $('days').replaceChildren(...report.periods.map(p => {
    const played = p.counters.played || 0, column = make('div'), bar = make('i');
    bar.style.height = 100 * played / most + '%';
    column.append(bar);
    column.onpointerenter = () => { $('day').textContent = p.name + ': ' + time(played) + ', відкриттів ' + number(p.counters.opens || 0); };
    return column;
  }));
  $('day').textContent = report.periods.length ? 'Наведіть на стовпчик.' : 'Поки немає даних.';
  $('axis').replaceChildren(make('span', report.periods[0]?.name), make('span', report.periods.at(-1)?.name));
  rows($('table'), report.periods.toReversed().map(p => [p.name, number(p.counters.opens || 0) + ' відкр.', time(p.counters.played || 0)]));

  rows($('modes'), byPrefix(all, 'mode:').map(([k, s]) => [word(k), time(s)]));
  rows($('deeds'), byPrefix(all, 'deed:').map(([k, n]) => [word(k), number(n)]));
  rows($('errors'), byPrefix(all, 'error:').map(([k, n]) => [word(k), number(n)]), 'Помилок немає');
  rows($('devices'), [...byPrefix(all, 'device:').map(([k, n]) => [word(k), number(n) + ' відкр., ' + (get('fps-weight:' + k) ? number(get('fps:' + k) / get('fps-weight:' + k)) + ' к/с' : 'без гри')]), ...byPrefix(all, 'build:').slice(0, 8).map(([k, n]) => ['Версія ' + k, number(n) + ' відкр.'])]);

  // Of the players who were new on some day, how many came back exactly N days later.
  const news = new Map(report.periods.map(p => [p.name, p.counters['day:0'] || 0])), today = Date.now();
  rows($('returns'), [1, 7, 30].map(n => {
    let were = 0, back = 0;
    for (const [day, count] of news) {
      const then = Date.parse(day) + n * 864e5;
      if (day.length !== 10 || then + 864e5 > today) continue;
      were += count;
      back += report.periods.find(p => p.name === new Date(then).toISOString().slice(0, 10))?.counters['day:' + n] || 0;
    }
    return ['Через ' + n + (n === 1 ? ' день' : ' днів'), were ? number(back) + ' з ' + number(were) : 'ще рано', percent(back, were)];
  }));
  const begun = get('day:0');
  rows($('firsts'), [['Відкрили вперше', begun], ['Дочекались міста', get('first:loaded')], ['Рушили', get('first:moved')], ['Поїхали в авто', get('first:drove')], ['Проїхали 1 км', get('first:drove-km')], ['Вийшли з авто', get('first:left-car')]].map(([name, n]) => [name, number(n), percent(n, begun)]));
  rows($('used'), byPrefix(all, 'used:').map(([k, n]) => [word(k), percent(n, get('sessions')) + ' сеансів']));
  rows($('last'), byPrefix(all, 'last:').map(([k, n]) => [word(k), percent(n, get('sessions'))]));
  rows($('from'), byPrefix(all, 'from:').slice(0, 15).map(([k, n]) => [word(k), number(n)]));
  const hours = Array.from({ length: 24 }, (_, h) => get('hour:' + h)), rush = Math.max(1, ...hours);
  $('hours').replaceChildren(...hours.map((n, h) => {
    const column = make('div'), bar = make('i');
    bar.style.height = 100 * n / rush + '%';
    column.append(bar);
    column.onpointerenter = () => { $('hour').textContent = h + ':00, відкриттів ' + number(n); };
    return column;
  }));

  rows($('stuck'), Object.entries(report.stuck).sort((a, b) => b[1] - a[1]).slice(0, 50).map(([key, n]) => {
    const [reason, x, z] = key.split(':'), link = make('a', x + ', ' + z);
    link.href = GAME + '/drive?drive=0&at=' + x + ',' + z + ',0'; link.target = '_blank'; link.rel = 'noreferrer';
    return [link, word(reason), number(n)];
  }));
  const chosen = $('mode').value, modes = [...new Set(Object.keys(report.cells).map(k => k.split(':')[0]))].filter(m => m !== 'exit').sort();
  $('mode').replaceChildren(new Option('Усі режими', ''), ...modes.map(m => new Option(word(m), m)), new Option('Де виходять із гри', 'exit'));
  $('mode').value = chosen === 'exit' || modes.includes(chosen) ? chosen : '';
  drawHeat();
}

let heat = new Map();
function drawHeat() {
  const mode = $('mode').value;
  heat = new Map();
  for (const [key, s] of Object.entries(report.cells)) { const [m, cell] = key.split(':'); if (mode ? m === mode : m !== 'exit') heat.set(+cell, (heat.get(+cell) || 0) + s); }
  // The picture of the town is dark: the lightest squares are the busiest.
  const canvas = $('heat').getContext('2d'), ramp = ['#1757ac', '#2370cd', '#338ced', '#6aabf1', '#9dc8f7', '#cce3fd', '#ffffff'];
  const top = Math.log1p(Math.max(1, ...heat.values()));
  canvas.clearRect(0, 0, ACROSS, ACROSS);
  canvas.globalAlpha = 0.8;
  for (const [cell, s] of heat) { canvas.fillStyle = ramp[Math.min(6, Math.floor(7 * Math.log1p(s) / top))]; canvas.fillRect(cell % ACROSS, Math.floor(cell / ACROSS), 1, 1); }
}
// The squares reach a little beyond the picture of the town.
Object.assign($('heat').style, { left: 100 * (FROM - MAP.from) / MAP.size + '%', top: 100 * (FROM - MAP.from) / MAP.size + '%', width: 100 * CELL * ACROSS / MAP.size + '%', height: 100 * CELL * ACROSS / MAP.size + '%', right: 'auto', bottom: 'auto' });

let view = { x: 0, y: 0, zoom: 1 }, drag = null;
function look(x, y, zoom) {
  const size = $('map').clientWidth;
  zoom = Math.min(40, Math.max(1, zoom));
  view = { zoom, x: Math.min(0, Math.max(size - size * zoom, x)), y: Math.min(0, Math.max(size - size * zoom, y)) };
  $('world').style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + zoom + ')';
}
const inMap = e => { const r = $('map').getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function centre() { const size = $('map').clientWidth, zoom = 5, at = v => size / 2 - size * zoom * (v - MAP.from) / MAP.size; look(at(570), at(360), zoom); }
function zoomAt(x, y, by) { const zoom = Math.min(40, Math.max(1, view.zoom * by)), k = zoom / view.zoom; look(x - (x - view.x) * k, y - (y - view.y) * k, zoom); }
$('map').addEventListener('wheel', e => { e.preventDefault(); zoomAt(...inMap(e), Math.exp(-e.deltaY / 400)); }, { passive: false });
for (const [id, by] of [['closer', 1.6], ['farther', 1 / 1.6]]) $(id).onclick = () => { const half = $('map').clientWidth / 2; zoomAt(half, half, by); };
$('map').onpointerdown = e => { drag = [e.clientX - view.x, e.clientY - view.y]; $('map').setPointerCapture(e.pointerId); };
$('map').onpointerup = $('map').onpointercancel = () => { drag = null; };
$('map').onpointermove = e => {
  if (drag) return look(e.clientX - drag[0], e.clientY - drag[1], view.zoom);
  const scale = MAP.size / ($('map').clientWidth * view.zoom), [px, py] = inMap(e);
  const x = MAP.from + (px - view.x) * scale, z = MAP.from + (py - view.y) * scale;
  const s = heat.get(Math.floor((z - FROM) / CELL) * ACROSS + Math.floor((x - FROM) / CELL));
  $('tip').textContent = Math.round(x) + ', ' + Math.round(z) + (s ? ': ' + ($('mode').value === 'exit' ? 'виходів ' + number(s) : time(s)) : ': нічого');
};
$('town').onclick = centre;
$('mode').onchange = drawHeat;

let key = '';
try { key = localStorage.getItem('stats.key') || ''; } catch {}
async function load() {
  const day = back => new Date(Date.now() - back * 864e5).toISOString().slice(0, 10);
  if (!key) { $('login').hidden = false; return; }
  let response = null;
  try { response = await fetch('/api/report?from=' + day($('range').value - 1) + '&to=' + day(0), { headers: { authorization: 'Bearer ' + key } }); } catch {}
  const ok = response?.ok === true;
  $('login').hidden = ok;
  document.querySelector('main').hidden = !ok;
  if (!ok) { $('problem').textContent = response?.status === 401 ? 'Ключ не підходить' : response?.status === 503 ? 'На сервері не задано ключ' : 'Сервер не відповідає'; return; }
  try { localStorage.setItem('stats.key', key); } catch {}
  const first = !report;
  report = await response.json();
  draw();
  if (first) centre();
}
$('login').onsubmit = e => { e.preventDefault(); key = $('key').value.trim(); load(); };
$('range').onchange = load;
load();
</script>
</html>
`;
