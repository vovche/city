// A cap over the skull with its own edge line: the crown of a hat.
import { BONE } from '../../../src/render/avatars/people-bones';
import type { HeadMap } from './head-map';
import { grid, mix, rigid, smooth, type Piece } from './mesh-kit';

const DEG = Math.PI / 180;
/** Edge by angle from the face: how far down from the crown the cap reaches, degrees. */
type EdgeLine = readonly [angle: number, down: number][];

interface Cap {
  line: EdgeLine;
  /** Thickness at the crown and at the sides, in head sizes. */
  top: number;
  side: number;
  region: number;
}

export interface CapShape {
  columns: number;
  rows: number;
}
export const NEAR_CAP: CapShape = { columns: 18, rows: 7 };

function lineAt(line: EdgeLine, around: number): number {
  const angle = 180 - Math.abs(180 - ((around / DEG) % 360));
  for (let i = 1; i < line.length; i++) {
    const [a1, d1] = line[i]!;
    if (angle > a1) continue;
    const [a0, d0] = line[i - 1]!;
    return mix(d0, d1, smooth(a0, a1, angle)) * DEG;
  }
  return line.at(-1)![1] * DEG;
}

export function skullCap(head: HeadMap, cap: Cap, { columns, rows }: CapShape): Piece {
  const points = Array.from({ length: rows + 1 }, (_, r) => {
    const t = r / rows;
    return Array.from({ length: columns }, (_, c) => {
      const around = (c / columns) * Math.PI * 2;
      const down = Math.max(0.001, lineAt(cap.line, around) * t);
      const lift = mix(cap.top, cap.side, smooth(0.1, 0.8, t));
      return head.at(around, r === 0 ? 0 : down, lift * head.size);
    });
  });
  return grid(points, true, { skin: rigid(BONE.head), region: cap.region });
}
