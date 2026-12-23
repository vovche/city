// The HUD sends typed commands. Neither the HUD nor the renderer mutates tool state.
import type { RoadPolicy, ZoneKind, PrivatePolicy } from '../plan';
import type { ProjectId } from '../building-projects';
import type { Pt } from '../geometry';

export type ZoneShape = 'rectangle' | 'polygon';
export type PlanAction =
  | { type: 'preset'; project: ProjectId }
  | { type: 'draw' | 'cancel' | 'finish' | 'back' | 'remove' | 'reset' }
  | { type: 'street'; all: boolean }
  | { type: 'policy'; patch: RoadPolicy }
  | { type: 'name'; name: string }
  | { type: 'shape'; shape: ZoneShape }
  | { type: 'zone'; kind: ZoneKind }
  | { type: 'private'; patch: PrivatePolicy }
  | { type: 'brush'; radius?: number; perHa?: number };

interface PlanPanel {
  visible: boolean;
  selected: boolean;
  drawing: boolean;
  canFinish: boolean;
  points: number;
  warning: string | null;
}

export interface RoadPanel extends PlanPanel {
  tool: 'road';
  name: string;
  id: string | null;
  ways: number;
  whole: boolean;
  policy: RoadPolicy;
  mixed: Record<keyof RoadPolicy, boolean>;
  kind: string;
  baseKind: string;
  length: number;
  editable: boolean;
  canReset: boolean;
  snapped: boolean;
}

export interface ZonePanel extends PlanPanel {
  tool: 'zone';
  id: string | null;
  kind: ZoneKind;
  policy: PrivatePolicy;
  shape: ZoneShape;
  area: number;
  dragging: boolean;
}

export interface NaturePanel {
  tool: 'nature';
  mode: 'brush' | 'clear';
  visible: boolean;
  kind: string;
  points: number;
  area: number;
  perHa: number;
  radius: number;
  count: number;
  warning: string | null;
}

export const distance = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export { polylineLengthM as lineLength } from '../stats';

export function planKey(code: string): PlanAction | null {
  switch (code) {
    case 'Escape':
      return { type: 'cancel' };
    case 'Delete':
      return { type: 'remove' };
    case 'Backspace':
      return { type: 'back' };
    case 'Enter':
    case 'NumpadEnter':
      return { type: 'finish' };
    default:
      return null;
  }
}
