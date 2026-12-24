// The per-car numbers the shader reads: matrix, look and dent, and a thin-instance mesh that
// takes them. Everything is copied into flat arrays, so a frame allocates nothing per car.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';

export const MATRIX_FLOATS = 16;
/** Packed paint, wheel roll, steering, packed lamps. */
export const LOOK_ATTRIBUTE = 'carLook';
/** Middle of the blow x, z in car axes, damage 0…1, seed of the creases. */
export const DENT_ATTRIBUTE = 'carDent';
const VECTOR_FLOATS = 4;
/** Matrix, look and dent of one car in a list. */
export const CAR_FLOATS = MATRIX_FLOATS + VECTOR_FLOATS * 2;
export const LOOK_OFFSET = MATRIX_FLOATS;
export const DENT_OFFSET = MATRIX_FLOATS + VECTOR_FLOATS;

/** Brake steps in the packed lamp number. */
export const BRAKE_STEPS = 15;
export const SIGNAL_UNIT = (BRAKE_STEPS + 1) * 2;

type Rgb = readonly [number, number, number];

/** 24-bit colour in one float (exact below 2^24). */
export function packPaint([r, g, b]: Rgb): number {
  const byte = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 255);
  return byte(r) + byte(g) * 256 + byte(b) * 65536;
}

/** `signal`: −1 left, 1 right. */
export function packLamps(lights: boolean, brake: number, signal: number): number {
  const step = Math.round(Math.min(1, Math.max(0, brake)) * BRAKE_STEPS);
  const side = signal < 0 ? 1 : signal > 0 ? 2 : 0;
  return (lights ? 1 : 0) + step * 2 + side * SIGNAL_UNIT;
}

/** A mesh drawn once for every car pushed since `clear`. */
export class CarInstances {
  private matrices = new Float32Array(0);
  private looks = new Float32Array(0);
  private dents = new Float32Array(0);
  private used = 0;
  private dented = false;
  private uploadedDents = false;

  constructor(
    readonly mesh: Mesh,
    capacity: number,
  ) {
    mesh.isPickable = false;
    mesh.thinInstanceEnablePicking = false;
    mesh.doNotSyncBoundingInfo = true;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.freezeWorldMatrix();
    this.reserve(Math.max(1, capacity));
    mesh.setEnabled(false);
  }

  get count(): number {
    return this.used;
  }

  clear(): void {
    this.used = 0;
    this.dented = false;
  }

  /** Copies one car (CAR_FLOATS numbers from `at`). */
  push(from: Float32Array, at: number): void {
    if ((this.used + 1) * MATRIX_FLOATS > this.matrices.length) this.reserve(this.used * 2);
    const matrix = this.used * MATRIX_FLOATS;
    const vector = this.used * VECTOR_FLOATS;
    for (let i = 0; i < MATRIX_FLOATS; i++) this.matrices[matrix + i] = from[at + i]!;
    for (let i = 0; i < VECTOR_FLOATS; i++) {
      this.looks[vector + i] = from[at + LOOK_OFFSET + i]!;
      this.dents[vector + i] = from[at + DENT_OFFSET + i]!;
    }
    if (this.dents[vector + 2]! > 0) this.dented = true;
    this.used++;
  }

  /** Uploads what changed size or content; an empty list hides the mesh. */
  flush(): void {
    const { mesh, used } = this;
    if (mesh.isEnabled(false) !== used > 0) mesh.setEnabled(used > 0);
    if (used === 0) return;
    mesh.thinInstanceCount = used;
    mesh.thinInstancePartialBufferUpdate('matrix', used, 0);
    mesh.thinInstancePartialBufferUpdate(LOOK_ATTRIBUTE, used, 0);
    if (this.dented || this.uploadedDents)
      mesh.thinInstancePartialBufferUpdate(DENT_ATTRIBUTE, used, 0);
    this.uploadedDents = this.dented;
  }

  dispose(): void {
    this.mesh.dispose(false, false);
  }

  private reserve(capacity: number): void {
    const grown = (from: Float32Array, floats: number): Float32Array<ArrayBuffer> => {
      const to = new Float32Array(capacity * floats);
      to.set(from);
      return to;
    };
    this.matrices = grown(this.matrices, MATRIX_FLOATS);
    this.looks = grown(this.looks, VECTOR_FLOATS);
    this.dents = grown(this.dents, VECTOR_FLOATS);
    this.mesh.thinInstanceSetBuffer('matrix', this.matrices, MATRIX_FLOATS, false);
    this.mesh.thinInstanceSetBuffer(LOOK_ATTRIBUTE, this.looks, VECTOR_FLOATS, false);
    this.mesh.thinInstanceSetBuffer(DENT_ATTRIBUTE, this.dents, VECTOR_FLOATS, false);
    // Setting a buffer shows all of it; only the pushed cars are real.
    this.mesh.thinInstanceCount = this.used;
  }
}
