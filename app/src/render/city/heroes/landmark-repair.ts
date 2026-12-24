// Faults of landmark models in the map packages up to December 2026, cured while a tile loads:
// facades upside down, a hidden underside that shows, seats that count as parked cars. Each cure
// recognises its fault, so a corrected package passes unchanged. Pure, runs in the worker.
import type { SourcePart, TileSource } from '../page-source';
import { connectedBodies, bodyBoxes } from './connected';
import { STANDING } from './hero-names';

/** Light school models count v from the bottom; right ones stay below this line of their sheet. */
const FLIPPED_SCHOOL = /^hero_lod_school-[235]$/;
const FLIPPED_ABOVE = 0.8;

export function flipSchool(part: SourcePart): void {
  const { uv, node } = part;
  if (!uv || !FLIPPED_SCHOOL.test(node)) return;
  let top = 0;
  for (let i = 1; i < uv.length; i += 2) top = Math.max(top, uv[i]!);
  if (top <= FLIPPED_ABOVE) return;
  for (let i = 1; i < uv.length; i += 2) uv[i] = 1 - uv[i]!;
}

/** Bottom of the hospital's parapet, exactly in the plane of its roof. */
const LANDMARK_ROOF = /^landmark_(roof|roof_dark|plaster|trim|stone)$/;
const LOOKS_DOWN = -0.98;
/** A face this large that looks down is the bottom of a whole wing: nobody can see it, m2. */
const HIDDEN_BOTTOM_M2 = 300;

export function dropHiddenBottoms(part: SourcePart): void {
  if (!LANDMARK_ROOF.test(part.material)) return;
  const { positions: p, normals: n, indices } = part;
  const kept: number[] = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const [a, b, c] = [indices[t]! * 3, indices[t + 1]! * 3, indices[t + 2]! * 3];
    const area =
      Math.abs(
        (p[b]! - p[a]!) * (p[c + 2]! - p[a + 2]!) - (p[c]! - p[a]!) * (p[b + 2]! - p[a + 2]!),
      ) / 2;
    if (n[a + 1]! < LOOKS_DOWN && area > HIDDEN_BOTTOM_M2) continue;
    kept.push(indices[t]!, indices[t + 1]!, indices[t + 2]!);
  }
  if (kept.length < indices.length) part.indices = Uint32Array.from(kept);
}

/** No parked car is longer than this, m: what is longer is a row of seats or a painted plinth. */
const LONGEST_CAR_M = 7;
const CAR_PAINT = /^car_/;

/** Splits long bodies off a part painted like a car, so that they are not taken for one. */
export function rescueSeats(part: SourcePart): SourcePart[] {
  if (!CAR_PAINT.test(part.material)) return [part];
  const { positions, indices } = part;
  const bodies = connectedBodies(positions, indices);
  const boxes = bodyBoxes(bodies, positions, indices);
  const cars: number[] = [];
  const seats: number[] = [];
  bodies.of.forEach((body, t) => {
    const o = body * 6;
    const long = Math.hypot(boxes[o + 3]! - boxes[o]!, boxes[o + 5]! - boxes[o + 2]!);
    (long > LONGEST_CAR_M ? seats : cars).push(
      indices[t * 3]!,
      indices[t * 3 + 1]!,
      indices[t * 3 + 2]!,
    );
  });
  if (!seats.length) return [part];
  return [
    { ...part, indices: Uint32Array.from(cars) },
    { ...part, indices: Uint32Array.from(seats), material: STANDING + part.material },
  ];
}

export function repairLandmarks({ parts, looks }: TileSource): TileSource {
  for (const part of parts) {
    flipSchool(part);
    dropHiddenBottoms(part);
  }
  return { looks, parts: parts.flatMap(rescueSeats) };
}
