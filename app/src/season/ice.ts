// Winter underfoot: frozen water that carries, and black ice on the roads. Every water of the town
// is frozen in winter, rivers too: one walks and drives on it, nobody swims or sinks. Pure.
import { seasonNow } from './state';

type WaterProbe = (x: number, z: number) => number | null;

let water: WaterProbe = () => null;

/** Told once where the water of the town is. */
export function setIceWater(probe: WaterProbe): void {
  water = probe;
}

/** Height of the ice that covers the water at a place, null in summer or over land. */
export const iceAt = (x: number, z: number): number | null =>
  seasonNow.winter ? water(x, z) : null;

/** Patches of black ice are where this is above; the roads of ground/winter-glsl.ts shine there. */
export const BLACK_ICE_FROM = 0.3;

const field = (x: number, z: number): number =>
  Math.sin(x * 0.071 + Math.sin(z * 0.053) * 2) * Math.sin(z * 0.083 + Math.sin(x * 0.047) * 2);

export const blackIce = (x: number, z: number): boolean => field(x, z) > BLACK_ICE_FROM;

/** The same field for the shaders: 0 none .. 1 glass. */
export const BLACK_ICE_GLSL = `
float blackIceAt(vec2 p) {
  float f = sin(p.x * 0.071 + sin(p.y * 0.053) * 2.0) * sin(p.y * 0.083 + sin(p.x * 0.047) * 2.0);
  return smoothstep(${BLACK_ICE_FROM.toFixed(2)} - 0.04, ${BLACK_ICE_FROM.toFixed(2)} + 0.06, f);
}
`;

/** How quickly a walker changes speed there, 1/s; null: at once, as in summer. */
export function footGrip(x: number, z: number): number | null {
  if (!seasonNow.winter) return null;
  return water(x, z) !== null || blackIce(x, z) ? 1.1 : 4.5;
}
