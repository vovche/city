// What the destruction needs to know of a breakable thing, and what it asks of whoever draws the
// town. Two answer: the merged meshes of the classic path (mesh-stage.ts) and the pages
// (render/city/debris/page-stage.ts).
import type { GroundBox } from '../drive/city-collision';
import type { HitMaterial } from './crash-effects';
import type { PropKind } from './prop-families';
import type { PropIndex } from './prop-index';
import type { RigidBody } from './rigid-body';

/** A thing a car can hit. */
export interface Prop {
  /** The same thing after its tile was loaded again. */
  readonly key: string;
  readonly kind: PropKind;
  readonly hit: HitMaterial;
  readonly box: GroundBox;
  readonly minY: number;
  readonly maxY: number;
}

/** Triangles of one part of a thing, `VERTEX` numbers per corner (shards.ts). */
export interface Shard {
  /** What the stage draws them with. */
  of: unknown;
  vertices: number[];
}

/** A piece on its way: corners in body axes. */
export interface DebrisBody extends RigidBody {
  readonly shards: readonly { readonly of: unknown; readonly vertices: Float32Array }[];
  /** The broken thing it came from. */
  readonly key: string;
}

export interface Place {
  x: number;
  y: number;
  z: number;
}

export interface PropStage<T extends Prop = Prop> {
  /** One shard per part, in the world. */
  read(thing: T): Shard[];
  /** Takes the thing and its wires out of the town; also when its tile came back. */
  takeOut(thing: T): void;
  putBack(thing: T): void;
  /** Uploads what `takeOut` and `putBack` changed; once per frame. */
  flush(): void;
  /** Middles of the shining parts of a lamp. */
  lampHeads(thing: T): Place[];
  /** Wires hang on it. */
  wired(thing: T): boolean;
  /** Draws the bodies where they are now; `repacked` when some came or went. */
  draw(bodies: readonly DebrisBody[], repacked: boolean): void;
  dispose(): void;
}

export interface PropIndexOptions<T extends Prop = Prop> {
  groundAt(x: number, z: number): number;
  /** The things of a tile are known, for the first time or again after a reload. */
  onTile(things: readonly T[]): void;
}

/** The breakable side of a town: what stands where, and how it is drawn when it goes. */
export interface PropTown<T extends Prop = Prop> {
  readonly stage: PropStage<T>;
  openIndex(options: PropIndexOptions<T>): PropIndex<T>;
}
