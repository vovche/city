// Real wheels for the licensed cars: the baked ones never turned. A lathed tyre, a stamped steel
// rim with holes, a brake disc behind it and a hub cap; the vertex shader rolls and steers them.
import { partClassByte, WHEEL_KIND, type PartClass } from './car-parts';

export interface WheelSpec {
  /** Middle of the tyre from the car's centre line, m. */
  x: number;
  z: number;
  radius: number;
  width: number;
}

export interface CarGeometryData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array | null;
  /** RGBA 0…255: tint and part class. */
  colours: Uint8Array;
  /** Wheel centre and WHEEL_KIND per vertex. */
  wheels: Float32Array | null;
  indices: Uint32Array;
}

type Rgb = readonly [number, number, number];
const TYRE: Rgb = [26, 26, 28];
const TREAD: Rgb = [20, 20, 21];
const STEEL: Rgb = [176, 180, 186];
const DISC: Rgb = [120, 116, 112];
const INSIDE: Rgb = [14, 14, 15];

/** Segments around the axle for each level of detail. */
const AROUND = [28, 16, 10] as const;
const RIM_SHARE = 0.68;

class WheelSoup {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly colours: number[] = [];
  readonly indices: number[] = [];

  /** Turns a profile piece (x, r) → (x, r) around the axle; `keep` leaves holes. */
  band(
    around: number,
    from: readonly [number, number],
    to: readonly [number, number],
    part: PartClass,
    colour: Rgb,
    keep: (segment: number) => boolean = () => true,
  ): void {
    const [dx, dr] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dr) || 1;
    // Profiles run from the inner side of the tyre outwards over the tread: outside is on the left.
    const [nx, nr] = [-dr / length, dx / length];
    const base = this.positions.length / 3;
    for (let i = 0; i <= around; i++) {
      const angle = (i / around) * Math.PI * 2;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      for (const [x, r] of [from, to]) {
        this.positions.push(x, r * cos, r * sin);
        this.normals.push(nx, nr * cos, nr * sin);
        this.colours.push(...colour, partClassByte(part));
      }
    }
    // Clockwise seen from outside, like every mesh of the right-handed scene.
    for (let i = 0; i < around; i++) {
      if (!keep(i)) continue;
      const a = base + i * 2;
      if (from[1] > 0) this.indices.push(a, a + 1, a + 2);
      if (to[1] > 0) this.indices.push(a + 1, a + 3, a + 2);
    }
  }
}

/** One wheel around the origin, outer face towards +x. */
function wheelSoup({ radius: r, width }: WheelSpec, level: number): WheelSoup {
  const soup = new WheelSoup();
  const around = AROUND[Math.min(level, AROUND.length - 1)]!;
  const half = width / 2;
  const rim = r * RIM_SHARE;
  if (level >= 2) {
    soup.band(around, [-half, r], [half, r], 'tyre', TREAD);
    soup.band(around, [half, r], [half, rim], 'tyre', TYRE);
    soup.band(around, [half, rim], [half - 0.02, 0], 'rim', STEEL);
    return soup;
  }
  const shoulder = 0.022;
  soup.band(around, [-half, rim], [-half, r - shoulder], 'tyre', INSIDE);
  soup.band(around, [-half, r - shoulder], [-half + shoulder, r], 'tyre', TYRE);
  soup.band(around, [-half + shoulder, r], [half - shoulder, r], 'tyre', TREAD);
  soup.band(around, [half - shoulder, r], [half, r - shoulder], 'tyre', TYRE);
  soup.band(around, [half, r - shoulder], [half - 0.004, rim], 'tyre', TYRE);
  soup.band(around, [half - 0.004, rim], [half - 0.014, rim * 0.93], 'chrome', STEEL);
  soup.band(around, [half - 0.014, rim * 0.93], [half - 0.05, rim * 0.86], 'rim', STEEL);
  const holes = (segment: number): boolean => level > 0 || segment % 2 === 0;
  soup.band(around, [half - 0.05, rim * 0.86], [half - 0.03, rim * 0.64], 'rim', STEEL, holes);
  soup.band(around, [half - 0.03, rim * 0.64], [half - 0.016, rim * 0.34], 'rim', STEEL);
  if (level === 0) {
    soup.band(around, [half - 0.07, rim * 0.9], [half - 0.07, 0], 'disc', DISC);
  }
  soup.band(around, [half - 0.016, rim * 0.34], [half + 0.004, rim * 0.29], 'chrome', STEEL);
  soup.band(around, [half + 0.004, rim * 0.29], [half + 0.008, 0], 'chrome', STEEL);
  return soup;
}

/** A wheel around the origin, outer face towards +x. */
interface Wheel {
  readonly positions: ArrayLike<number>;
  readonly normals: ArrayLike<number>;
  readonly colours: ArrayLike<number>;
  readonly indices: ArrayLike<number>;
}

/**
 * The body with its four wheels, each vertex knowing the axle it turns around. `own`: the wheel
 * of the model itself; without it one is turned on the lathe.
 */
export function withWheels(
  body: CarGeometryData,
  wheels: { front: WheelSpec; rear: WheelSpec },
  level: number,
  own?: Pick<CarGeometryData, 'positions' | 'normals' | 'colours' | 'uvs' | 'indices'>,
): CarGeometryData {
  const pieces = [wheels.front, wheels.rear].flatMap((spec, axle) => {
    const soup: Wheel = own ?? wheelSoup(spec, level);
    return [1, -1].map(side => ({ spec, soup, side, front: axle === 0 }));
  });
  const bodyVertices = body.positions.length / 3;
  const vertices = pieces.reduce((n, { soup }) => n + soup.positions.length / 3, bodyVertices);
  const triangles = pieces.reduce((n, { soup }) => n + soup.indices.length, body.indices.length);
  const out = {
    positions: new Float32Array(vertices * 3),
    normals: new Float32Array(vertices * 3),
    uvs: new Float32Array(vertices * 2),
    colours: new Uint8Array(vertices * 4),
    wheels: new Float32Array(vertices * 4),
    indices: new Uint32Array(triangles),
  };
  out.positions.set(body.positions);
  out.normals.set(body.normals);
  if (body.uvs) out.uvs.set(body.uvs);
  out.colours.set(body.colours);
  out.indices.set(body.indices);
  for (let i = 0; i < bodyVertices; i++) out.wheels[i * 4 + 3] = WHEEL_KIND.none;
  let vertex = bodyVertices;
  let index = body.indices.length;
  for (const { spec, soup, side, front } of pieces) {
    const { positions, normals, colours, indices } = soup;
    const centre = [side * spec.x, spec.radius, spec.z];
    const kind = front ? WHEEL_KIND.front : WHEEL_KIND.rear;
    const count = positions.length / 3;
    for (let i = 0; i < count; i++) {
      // The left wheel is the right one turned by half a turn around the vertical axis.
      const turn = [side, 1, side];
      for (let c = 0; c < 3; c++) {
        const at = (vertex + i) * 3 + c;
        out.positions[at] = positions[i * 3 + c]! * turn[c]! + centre[c]!;
        out.normals[at] = normals[i * 3 + c]! * turn[c]!;
      }
      out.wheels.set(centre, (vertex + i) * 4);
      out.wheels[(vertex + i) * 4 + 3] = kind;
    }
    out.colours.set(colours, vertex * 4);
    if (own?.uvs) out.uvs.set(own.uvs, vertex * 2);
    for (let i = 0; i < indices.length; i++) out.indices[index++] = indices[i]! + vertex;
    vertex += count;
  }
  return out;
}
