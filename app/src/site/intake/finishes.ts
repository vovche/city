import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { Scene } from '@babylonjs/core/scene';
import { publicUrl } from '../../render/public-url';
import type { Region } from '../cathedral/atlas';
import type { Paint, Rgb, Vec } from '../police/draw';

const SIZE = 1024;
const CELL = SIZE / 4;
const H = SIZE + CELL;
const FALLBACK = [
  '#d5c9b2',
  '#8f9b81',
  '#a5abb4',
  '#a3734c',
  '#425267',
  '#b29568',
  '#ae8860',
  '#52585b',
  '#c6e4fa',
  '#161d2e',
  '#434a54',
  '#edeae3',
  '#f3eddf',
  '#d4b68b',
  '#242426',
  '#205f81',
];

function area(x: number, y: number, width: number, height: number): Region {
  return {
    u0: (x + 3) / SIZE,
    u1: (x + width - 3) / SIZE,
    v0: 1 - (y + height - 3) / H,
    v1: 1 - (y + 3) / H,
  };
}

const unit: Rgb = [1, 1, 1];
export const chalk: Paint = { color: [0.92, 0.91, 0.86], gloss: 0.12 };
export const iron: Paint = { color: [0.5, 0.51, 0.5], gloss: 0.6 };
export const trim: Paint = { color: [0.15, 0.16, 0.17], gloss: 0.18 };
export const dark: Paint = { color: [0.06, 0.062, 0.07] };
export const lamp: Paint = { color: [1, 0.986, 0.93], glow: true };
export function tile(id: number, gloss = 0, color: Rgb = unit): Paint {
  return { color, region: area((id % 4) * CELL, Math.floor(id / 4) * CELL, CELL, CELL), gloss };
}

export const white = area(972, 1152, 48, 48);
export const sign: Paint = { color: unit, region: area(0, SIZE, 624, 208), gloss: 0.2 };
export const deskPlate: Paint = { color: unit, region: area(640, SIZE, 372, 96), gloss: 0.35 };
export const label: Paint = { color: unit, region: area(640, 1136, 316, 106) };

// A self-contained sheet of original, blank stationery and surfaces. No player data or records.
export async function sheet() {
  const img = new Image();
  img.src = publicUrl('/assets/things/office-materials.webp');
  try {
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

export function paintOffice(scene: Scene, img: HTMLImageElement | null) {
  const texture = new DynamicTexture('intake/finishes', { width: SIZE, height: H }, scene, true);
  const c = texture.getContext() as CanvasRenderingContext2D;
  c.fillStyle = 'white';
  c.fillRect(0, 0, SIZE, H);
  if (img) c.drawImage(img, 0, 0, SIZE, SIZE);
  else
    FALLBACK.forEach((color, i) => {
      c.fillStyle = color;
      c.fillRect((i % 4) * CELL, Math.floor(i / 4) * CELL, CELL, CELL);
    });
  const enamel = c.createLinearGradient(0, SIZE, 0, SIZE + 208);
  enamel.addColorStop(0, '#1c5181');
  enamel.addColorStop(1, '#0e2e4b');
  c.fillStyle = enamel;
  c.fillRect(0, SIZE, SIZE, 208);
  c.fillStyle = 'white';
  c.fillRect(964, 1137, 60, 110);
  c.strokeStyle = '#e2bc66';
  c.lineWidth = 3;
  c.strokeRect(13, SIZE + 13, 598, 182);
  c.fillStyle = '#ffcf54';
  c.fillRect(61, 1131, 114, 42);
  c.fillStyle = '#1271ce';
  c.fillRect(61, 1089, 114, 42);
  c.fillStyle = '#fbf6e8';
  c.textAlign = 'center';
  c.font = '700 75px system-ui';
  c.fillText('ТЦК та СП', 387, 1140);
  c.font = '600 25px system-ui';
  c.fillText('П Р И Й М А Л Ь Н Я', 387, 1180);
  c.font = '650 44px system-ui';
  c.fillText('ЧЕРГОВИЙ', 826, 1089);
  c.fillStyle = '#dac9a4';
  c.fillRect(640, 1136, 316, 106);
  c.fillStyle = '#483623';
  c.font = '600 50px system-ui';
  c.fillText('АРХІВ', 798, 1206);
  texture.update(true);
  texture.anisotropicFilteringLevel = 4;
  return texture;
}

// Diffuse daylight and two ceiling lights. Compute once at the vertices, including
// contact shade from the desk, shelves and walls. No additional light or shadow pass.
export function officeLight(night: boolean) {
  return (_room: string, [x, y, z]: Vec, n: Vec): [number, number, number] => {
    const v = -z;
    function areaLight(u: number, h: number, d: number, power: number) {
      const dx = u - x,
        dy = h - y,
        dz = v - d;
      const r = Math.hypot(dx, dy, dz) || 1;
      const incidence = Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / r);
      return (power * (0.27 + 0.73 * incidence)) / (1 + r * r * 0.34);
    }
    const edge = Math.max(0, 1 - Math.min(3.2 - Math.abs(x), 4.4 - v, v + 2) / 0.48);
    const desk = Math.exp(-((x / 1.26) ** 6 + ((v - 1.86) / 0.67) ** 4));
    const under = y < 0.73 ? desk * 0.46 : 0;
    const corner = 1 - 0.19 * Math.min(1, edge) - 0.18 * Math.exp(-y * 6);
    const bounce = 0.43 + 0.06 * n[1];
    const warm = areaLight(0.45, 2.77, 2.9, 0.63) + areaLight(-0.61, 2.76, -0.28, 0.47);
    const daylight = areaLight(-3.05, 1.98, 1.69, night ? 0.075 : 1.04);
    const shade = Math.max(0.18, corner * (1 - under));
    return [
      shade * (bounce + warm + daylight * 0.88),
      shade * (bounce + warm * 0.966 + daylight),
      shade * (bounce + warm * 0.886 + daylight * 1.14),
    ];
  };
}
