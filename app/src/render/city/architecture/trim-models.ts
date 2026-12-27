// Vertex coordinates are a corner of the original wall/opening (fractions of its
// dimensions) plus an offset in metres. Only the spans grow on a wider building.
type Anchor = readonly [x: number, y: number];
type Offset = readonly [x: number, y: number, depth: number];
type Paint = readonly [red: number, green: number, blue: number];

const LIMESTONE: Paint = [0.675, 0.64, 0.56];
const SLATE: Paint = [0.165, 0.17, 0.17];
const ZINC: Paint = [0.26, 0.275, 0.28];
const JOIN_M = 0.105;
const SILL_M = 0.13;
const BORDER_M = 0.105;
const PIPE_M = 0.055;
const PIPE_AT_M = 0.46;
const PIPE_FROM_WALL_M = 0.099;
const PIPE_SIDES = 8;

// Corner, displacement, normal, linear albedo with baked ambient shade.
export const MODEL_FLOATS = 11;

function model() {
  const vertices: number[] = [];
  const indices: number[] = [];
  function point([x, y]: Anchor, offset: Offset, [nx, ny, nz]: Offset, paint: Paint, ao = 1) {
    const inv = 1 / Math.hypot(nx, ny, nz);
    vertices.push(
      x,
      y,
      ...offset,
      nx * inv,
      ny * inv,
      nz * inv,
      paint[0] * ao,
      paint[1] * ao,
      paint[2] * ao,
    );
  }
  function quad(a: number, b: number, c: number, d: number) {
    indices.push(a, b, c, a, c, d);
  }
  const count = () => vertices.length / MODEL_FLOATS;

  // Follow a cross-section from the wall, over the lip and back under it.
  function ledge(
    at: number,
    overhang: number,
    y: number,
    depth: number,
    thickness: number,
    paint: Paint,
    back = -JOIN_M,
  ) {
    const start = count();
    for (const side of [-1, 1]) {
      const x = side * overhang;
      const corner: Anchor = [side / 2, at];
      point(corner, [x, y + thickness, back], [0, 1, 0], paint, 0.8);
      point(corner, [x, y + thickness * 0.84, depth], [0, 0.86, 1], paint);
      point(corner, [x, y, depth], [0, -0.23, 1], paint, 0.85);
      point(corner, [x, y, back], [0, -1, 0], paint, 0.37);
    }
    for (let i = start; i < start + 3; i++) quad(i, i + 1, i + 5, i + 4);
    quad(start, start + 3, start + 2, start + 1);
    quad(start + 4, start + 5, start + 6, start + 7);
  }

  function build() {
    return { vertices: Float32Array.from(vertices), indices: Uint16Array.from(indices) };
  }
  return { point, quad, ledge, count, build };
}

/** The map puts the opening 6 cm in front of the wall. The outside of the casing
 * goes back into that wall, the projecting lip on the inside meets the sash. */
export function casing() {
  const { point, quad, ledge, count, build } = model();
  function ring(pad: number, depth: number, lean: number, shade: number) {
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      point(
        [sx * 0.5, sy * 0.5 + 0.5],
        [sx * pad, sy * pad, depth],
        [sx * lean, sy * lean, 1],
        LIMESTONE,
        shade,
      );
    }
    const base = count() - 8;
    if (base >= 0)
      for (let i = 0; i < 4; i++) {
        const a = base + i,
          b = base + ((i + 1) % 4);
        quad(a, b, b + 4, a + 4);
      }
  }
  ring(BORDER_M + 0.025, -JOIN_M, 1.65, 0.4);
  ring(BORDER_M, 0.026, 0.55, 0.88);
  ring(BORDER_M - 0.017, 0.04, 0.05, 1);
  ring(0.01, 0.04, -0.05, 0.86);
  ring(-0.012, 0.006, -0.95, 0.58);
  ledge(0, BORDER_M + 0.045, -BORDER_M, SILL_M, 0.077, LIMESTONE);
  ledge(1, BORDER_M + 0.027, 0.042, 0.08, 0.063, LIMESTONE);
  ledge(1, BORDER_M + 0.06, 0.106, 0.11, 0.041, LIMESTONE);
  return build();
}

/** One cornice and one rainwater pipe per run. Collars stand off the pipe, the
 * last section at the bottom bends out and ends above the pavement. */
export function eaves() {
  const { point, quad, ledge, count, build } = model();
  ledge(1, 0.012, -0.36, 0.095, 0.157, LIMESTONE, -0.038);
  ledge(1, 0.05, -0.21, 0.158, 0.085, LIMESTONE, -0.038);
  ledge(1, 0.07, -0.126, 0.182, 0.046, SLATE, -0.038);
  // Narrow corner pilasters. Three strips round each projecting edge to the wall.
  for (const side of [-1, 1]) {
    const anchor = side / 2;
    const start = count();
    for (const [x, d, n, ao] of [
      [-0.025, -0.04, 1, 0.6],
      [0, 0.057, 0.36, 0.95],
      [0.29, 0.057, -0.28, 0.95],
      [0.32, -0.04, -1, 0.64],
    ] as const) {
      const offset = -x * side;
      point([anchor, 0], [offset, 0.34, d], [n * side, 0, 1], LIMESTONE, ao * 0.66);
      point([anchor, 1], [offset, -0.33, d], [n * side, 0, 1], LIMESTONE, ao);
    }
    for (let i = start; i < start + 6; i += 2) quad(i, i + 1, i + 3, i + 2);
  }

  function arc(
    at: number,
    dy: number,
    away: number,
    radius: number,
    paint: Paint,
    join = true,
    shade = 1,
  ) {
    const offset = count();
    for (let i = 0; i < PIPE_SIDES; i++) {
      const angle = (i * Math.PI * 2) / PIPE_SIDES;
      const x = Math.sin(angle),
        z = Math.cos(angle);
      point(
        [-0.5, at],
        [PIPE_AT_M + radius * x, dy, away + radius * z],
        [x, 0, z],
        paint,
        shade * (0.79 + 0.21 * z),
      );
      if (join) {
        const a = offset + i,
          b = offset + ((i + 1) % PIPE_SIDES);
        quad(a, b, b - PIPE_SIDES, a - PIPE_SIDES);
      }
    }
  }
  arc(1, -0.12, PIPE_FROM_WALL_M, PIPE_M, ZINC, false);
  for (const [at, y] of [
    [1, -0.55],
    [0.5, 0],
    [0, 0.92],
  ] as const) {
    arc(at, y + 0.03, PIPE_FROM_WALL_M, PIPE_M, ZINC);
    arc(at, y + 0.02, PIPE_FROM_WALL_M, PIPE_M + 0.01, SLATE);
    arc(at, y - 0.02, PIPE_FROM_WALL_M, PIPE_M + 0.01, SLATE);
    arc(at, y - 0.03, PIPE_FROM_WALL_M, PIPE_M, ZINC);
  }
  arc(0, 0.66, PIPE_FROM_WALL_M, PIPE_M, ZINC);
  arc(0, 0.58, 0.122, PIPE_M, ZINC);
  arc(0, 0.48, 0.225, PIPE_M, ZINC);
  arc(0, 0.488, 0.218, PIPE_M - 0.008, SLATE);
  arc(0, 0.56, 0.15, PIPE_M - 0.008, SLATE, true, 0.25);
  return build();
}
