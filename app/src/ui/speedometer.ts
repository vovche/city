// Compact arc speedometer: inline SVG, shown only while driving or flying.
// The arc fills from 0 to MAX_KMH; the number in the middle is the current speed.

import { DIAL_LIMIT_KMH, GEAR_IDLE_MPS } from '../drive/engine-speed';

const SVG_NS = 'http://www.w3.org/2000/svg';
export const MAX_KMH = DIAL_LIMIT_KMH;
const ARC_PATH = 'M 29.21 113.57 A 62 62 0 1 1 130.79 113.57';
const START_DEG = 145;
const SWEEP_DEG = 250;
const TICKS = 40;
function dialTicks(major: boolean) {
  const d = [];
  for (let i = 0; i <= TICKS; i++) {
    if ((i % 5 === 0) !== major) continue;
    const a = ((START_DEG + (SWEEP_DEG * i) / TICKS) * Math.PI) / 180;
    const point = (r: number) =>
      [(80 + Math.cos(a) * r).toFixed(2), (78 + Math.sin(a) * r).toFixed(2)].join(' ');
    d.push('M' + point(70) + 'L' + point(major ? 65 : 67));
  }
  return d.join('');
}

export interface Speedometer {
  element: HTMLDivElement;
  setSpeed(kmh: number | null, forwardMps?: number): void;
  setVisible(visible: boolean): void;
  /** A line naming a special speed mode; null hides it. */
  setMode(text: string | null): void;
  /** Height above the ground in metres while flying; null hides the line. */
  setAltitude(metres: number | null): void;
  dispose(): void;
}

export function createSpeedometer(initialVisible = true): Speedometer {
  const root = document.createElement('div');
  root.className = 'bell-speed';
  root.setAttribute('role', 'img');
  root.setAttribute('aria-label', 'Швидкість');
  root.hidden = true;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 160 147');
  svg.setAttribute('class', 'bell-speed__svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '160');
  svg.setAttribute('height', '147');

  const track = document.createElementNS(SVG_NS, 'path');
  track.setAttribute('d', ARC_PATH);
  track.setAttribute('class', 'bell-speed__track');
  track.setAttribute('pathLength', '100');

  const progress = document.createElementNS(SVG_NS, 'path');
  progress.setAttribute('d', ARC_PATH);
  progress.setAttribute('class', 'bell-speed__progress');
  progress.setAttribute('pathLength', '100');
  progress.setAttribute('stroke-dasharray', '100');
  progress.setAttribute('stroke-dashoffset', '100');

  const valueText = document.createElementNS(SVG_NS, 'text');
  valueText.setAttribute('class', 'bell-speed__value');
  valueText.setAttribute('x', '80');
  valueText.setAttribute('y', '88');
  valueText.setAttribute('text-anchor', 'middle');
  valueText.textContent = '0';

  const unitText = document.createElementNS(SVG_NS, 'text');
  unitText.setAttribute('class', 'bell-speed__label');
  unitText.setAttribute('x', '80');
  unitText.setAttribute('y', '110');
  unitText.setAttribute('text-anchor', 'middle');
  unitText.textContent = 'КМ/ГОД';

  const ticks = document.createElementNS(SVG_NS, 'path');
  ticks.setAttribute('class', 'bell-speed__ticks');
  ticks.setAttribute('d', dialTicks(false));
  const indices = document.createElementNS(SVG_NS, 'path');
  indices.setAttribute('class', 'bell-speed__major');
  indices.setAttribute('d', dialTicks(true));
  const ends = [0, MAX_KMH].map((n, i) => {
    const text = document.createElementNS(SVG_NS, 'text');
    text.setAttribute('class', 'bell-speed__end');
    text.setAttribute('x', i ? '122' : '38');
    text.setAttribute('y', '129');
    text.setAttribute('text-anchor', 'middle');
    text.textContent = String(n);
    return text;
  });
  const badge = document.createElementNS(SVG_NS, 'rect');
  badge.setAttribute('class', 'bell-speed__badge');
  badge.setAttribute('x', '65');
  badge.setAttribute('y', '29');
  badge.setAttribute('width', '30');
  badge.setAttribute('height', '21');
  badge.setAttribute('rx', '6');
  const direction = document.createElementNS(SVG_NS, 'text');
  direction.setAttribute('class', 'bell-speed__direction');
  direction.setAttribute('x', '80');
  direction.setAttribute('y', '45');
  direction.setAttribute('text-anchor', 'middle');
  svg.append(ticks, indices, track, progress, badge, direction, valueText, unitText, ...ends);
  const altitude = document.createElement('div');
  altitude.className = 'bell-speed__alt';
  altitude.hidden = true;
  const mode = document.createElement('div');
  mode.className = 'bell-speed__alt';
  mode.hidden = true;
  root.append(svg, altitude, mode);
  let lastMode: string | null = null;
  let lastAltitude: number | null = null;

  let visible = initialVisible;
  let current: number | null = null;
  // The app calls every frame; the DOM is written only when what it shows changes.
  let shown = false;
  let lastValue = -1;
  let lastOffset = '';
  let gear = '';
  let shownGear = '';

  const render = (): void => {
    const show = visible && current !== null;
    if (show !== shown) {
      shown = show;
      root.hidden = !show;
    }
    if (!show || current === null) return;
    // The number is the real speed; only the arc is full at MAX_KMH (boosted flight doubles it).
    const kmh = Math.max(0, current);
    const rounded = Math.round(kmh);
    if (gear !== shownGear || rounded !== lastValue) {
      if (rounded !== lastValue) valueText.textContent = String(rounded);
      if (gear !== shownGear) direction.textContent = gear;
      shownGear = gear;
      lastValue = rounded;
      const travel = gear === 'R' ? ', задній хід' : gear === 'D' ? ', вперед' : '';
      root.setAttribute('aria-label', `Швидкість ${rounded} кілометрів за годину${travel}`);
    }
    const offset = (100 - (Math.min(kmh, MAX_KMH) / MAX_KMH) * 100).toFixed(1);
    if (offset !== lastOffset) {
      lastOffset = offset;
      progress.setAttribute('stroke-dashoffset', offset);
    }
  };

  return {
    element: root,
    setSpeed(kmh, forwardMps) {
      gear =
        forwardMps === undefined
          ? ''
          : forwardMps < -GEAR_IDLE_MPS
            ? 'R'
            : forwardMps > GEAR_IDLE_MPS
              ? 'D'
              : '–';
      current = kmh === null || !Number.isFinite(kmh) ? null : Math.max(0, kmh);
      render();
    },
    setMode(text) {
      if (text === lastMode) return;
      lastMode = text;
      mode.hidden = text === null;
      mode.textContent = text ?? '';
    },
    setAltitude(metres) {
      const rounded = metres === null || !Number.isFinite(metres) ? null : Math.round(metres);
      if (rounded === lastAltitude) return;
      lastAltitude = rounded;
      altitude.hidden = rounded === null;
      if (rounded !== null) altitude.textContent = `висота ${rounded} м`;
    },
    setVisible(next) {
      visible = next;
      render();
    },
    dispose() {
      root.remove();
    },
  };
}
