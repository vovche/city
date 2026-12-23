// Body shell of a hero car: the loft grid of hero-surface split at creases and wheel-arch edges
// (so hard edges keep two normals), mirrored to the left half, with a material slot per quad.
// `bodyPatch` lays thin surface-following panels (glass, lamps, seams) over the shell.
import { HeroBuilder, gridNormals, type V3 } from './hero-builder';
import { Slot } from './hero-slots';
import type { HeroSpec } from './hero-spec';
import { CREASES, KEY_COUNT, sectionPoint, type ArchLift, type HeroSurface } from './hero-surface';

/** Section subdivisions per keypoint segment (roof … underbody). */
const SECTION_STEPS = [7, 3, 5, 2, 5, 3, 3, 2, 3];
const CORNER_STATIONS = 16;
const BODY_STATION_STEP_M = 0.035;

interface StationRef {
  a: number;
  lift: ArchLift;
}

/** Station runs of the base grid; a run ends where a wheel-arch edge needs a vertical face. */
function stationRuns(surface: HeroSurface): StationRef[][] {
  const { spec, bodyZ } = surface;
  const marks: { z: number; enter: boolean }[] = [];
  for (const zA of spec.archZ) {
    marks.push({ z: zA - spec.archRadius, enter: true }, { z: zA + spec.archRadius, enter: false });
  }
  const runs: StationRef[][] = [[]];
  const push = (a: number, lift: ArchLift = 'auto'): void => {
    runs[runs.length - 1]!.push({ a, lift });
  };
  for (let i = 0; i < CORNER_STATIONS; i++) push(i / CORNER_STATIONS);
  const steps = Math.ceil((bodyZ[1] - bodyZ[0]) / BODY_STATION_STEP_M);
  const zs: number[] = [];
  for (let i = 0; i <= steps; i++) zs.push(bodyZ[0] + ((bodyZ[1] - bodyZ[0]) * i) / steps);
  let mark = 0;
  for (const z of zs) {
    while (mark < marks.length && marks[mark]!.z <= z) {
      const m = marks[mark++]!;
      const a = surface.aOfZ(m.z);
      // Arch edge: a zero-length run between the unlifted and the lifted section is the
      // vertical face of the opening; the runs around it keep their own normals.
      const first: ArchLift = m.enter ? 'off' : 'edge';
      const second: ArchLift = m.enter ? 'edge' : 'off';
      push(a, first);
      runs.push([
        { a, lift: first },
        { a, lift: second },
      ]);
      runs.push([{ a, lift: second }]);
    }
    if (Math.abs(z - (marks[mark - 1]?.z ?? Infinity)) > 1e-4) push(surface.aOfZ(z));
  }
  for (let i = 1; i <= CORNER_STATIONS; i++) push(2 + i / CORNER_STATIONS);
  return runs.filter(run => run.length > 1);
}

/** Section b values of one crease-free run of keypoints [k0, k1]. */
function runColumns(k0: number, k1: number): number[] {
  const cols: number[] = [];
  for (let k = k0; k < k1; k++) {
    const steps = SECTION_STEPS[k]!;
    for (let s = 0; s < steps; s++) cols.push(k + s / steps);
  }
  cols.push(k1);
  return cols;
}

function creaseRuns(): [number, number][] {
  const runs: [number, number][] = [];
  let start = 0;
  for (let k = 1; k < KEY_COUNT; k++) {
    if (CREASES[k] || k === KEY_COUNT - 1) {
      runs.push([start, k]);
      start = k;
    }
  }
  return runs;
}

/** Material of a shell quad at station z in keypoint segment `seg`. */
export function shellSlot(spec: HeroSpec, z: number, seg: number): Slot {
  if (seg === 8) return Slot.well;
  if (z < spec.cowlZ || z > spec.rearBaseZ) return Slot.paint;
  if (seg === 0) {
    if (z < spec.roofFrontZ) return Slot.glass;
    return z < spec.roofRearZ ? Slot.paint : Slot.glass;
  }
  if (seg === 1) return z < spec.roofFrontZ ? Slot.gloss : Slot.paint;
  if (seg === 2) return z < spec.cPillarZ ? Slot.gloss : Slot.paint;
  return Slot.paint;
}

const mirror = (p: V3): V3 => [-p[0], p[1], p[2]];

/** Emits a right-half grid and its mirror; seam vertices (x = 0) get symmetric normals. */
export function emitMirrored(
  builder: HeroBuilder,
  points: V3[][],
  slotOf: (r: number, c: number) => Slot | null,
): void {
  const normals = gridNormals(points);
  for (let r = 0; r < points.length; r++) {
    for (let c = 0; c < points[r]!.length; c++) {
      if (Math.abs(points[r]![c]![0]) > 1e-6) continue;
      const n = normals[r]![c]!;
      const len = Math.hypot(n[1], n[2]) || 1;
      normals[r]![c] = [0, n[1] / len, n[2] / len];
    }
  }
  builder.gridSlots(points, normals, slotOf);
  builder.gridSlots(
    points.map(row => row.map(mirror)),
    normals.map(row => row.map(mirror)),
    slotOf,
    true,
  );
}

export function buildShell(builder: HeroBuilder, surface: HeroSurface): void {
  const runs = stationRuns(surface);
  for (const [k0, k1] of creaseRuns()) {
    const cols = runColumns(k0, k1);
    for (const run of runs) {
      const stations = run.map(ref => surface.station(ref.a, ref.lift));
      const points = stations.map(st => cols.map(b => sectionPoint(st.keys, b)));
      emitMirrored(builder, points, (r, c) => {
        const z = (stations[r]!.z + stations[r + 1]!.z) / 2;
        return shellSlot(surface.spec, z, Math.floor(cols[c]! + 1e-9));
      });
    }
  }
}

export interface PatchSpec {
  slot: Slot;
  a0: number;
  a1: number;
  /** Section range at station a. */
  b0: (a: number) => number;
  b1: (a: number) => number;
  /** Outward offset from the shell, m. */
  offset: number;
  stepsA: number;
  stepsB: number;
}

/** A thin panel that follows the shell over [a0, a1] × [b0(a), b1(a)], on both sides. */
export function bodyPatch(builder: HeroBuilder, surface: HeroSurface, patch: PatchSpec): void {
  const points: V3[][] = [];
  for (let i = 0; i <= patch.stepsA; i++) {
    const a = patch.a0 + ((patch.a1 - patch.a0) * i) / patch.stepsA;
    const keys = surface.station(a).keys;
    const lo = patch.b0(a);
    const hi = patch.b1(a);
    const row: V3[] = [];
    for (let j = 0; j <= patch.stepsB; j++)
      row.push(sectionPoint(keys, lo + ((hi - lo) * j) / patch.stepsB));
    points.push(row);
  }
  const normals = gridNormals(points);
  const lifted = points.map((row, r) =>
    row.map((p, c): V3 => {
      const n = normals[r]![c]!;
      return [p[0] + n[0] * patch.offset, p[1] + n[1] * patch.offset, p[2] + n[2] * patch.offset];
    }),
  );
  emitMirrored(builder, lifted, () => patch.slot);
}
