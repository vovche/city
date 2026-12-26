import type { Canvas } from './art';
import type { P2, Quad } from './details';
import type { Shape, Span } from './loft';
import type { Look, Soup } from './soup';

export interface Kit {
  soup: Soup;
  shape: Shape;
  /** Pictures of the car: its two ends as seen from outside, and one flank (distance, height). */
  front: Canvas;
  rear: Canvas;
  side: Canvas;
  /** A lamp on an end face, both sides, in a dark surround `rim` m wide. */
  lamp(end: 'front' | 'rear', corners: Quad, look: Look, rim?: number): void;
  roundHeadlights(x: number, y: number, radius: number): void;
  /** One sheet on an end face, following its curve. */
  patch(end: 'front' | 'rear', corners: Quad, look: Look, lift?: number): void;
  /** A polygon on an end picture and its mirror image. */
  both(end: Canvas, points: readonly P2[], ink: readonly [number, number, number, number?]): void;
}

export interface Design {
  name: string;
  kind: 'sedan' | 'hatchback';
  /** `hero`: only the player's own car; never in traffic or at the kerb. */
  role: 'car' | 'hero';
  /** Share among the cars of the town; the old ones weigh 3. */
  weight?: number;
  /** Lacquer of the body, 0…255; lamps, lines and badges are painted over it. */
  paint: readonly [number, number, number];
  shape: Shape;
  /** Height of the plates' middle. */
  plates: { front: number; rear: number; bumperDepth?: number };
  /** The number of the player's own car; others carry the plates of the game. */
  ownPlate?: string;
  dress(kit: Kit): void;
}

export const windows = (...spans: Span[]): Span[] => spans;
