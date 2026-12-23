// BCT1 is a flat packet for the static geometry of one city tile. One transfer,
// native little-endian views, no object graph or JSON on the rendering thread.
// A short directory is followed by UTF-8 strings and the aligned buffer views.
export const TILE_MAGIC = 0x31544342; // BCT1
export const HEADER_WORDS = 4;
export const ROW_WORDS = 34;
export const ROW_FIELDS = 12;
export const MAX_NAME_BYTES = 1024;
export const MAX_MESHES = 1024;
export const MAX_PACKET_BYTES = 128 * 1024 * 1024;
export const TileFlag = {
  packed: 1,
  shortUv: 2,
  twoSided: 4,
  mask: 8,
  repeatU: 16,
  repeatV: 32,
} as const;

export function isBinaryTile(bytes: ArrayBuffer): boolean {
  return (
    bytes.byteLength >= HEADER_WORDS * 4 && new DataView(bytes).getUint32(0, true) === TILE_MAGIC
  );
}

export interface TilePart {
  name: string;
  material: string;
  surface: number;
  flags: number;
  positions: Int16Array | Float32Array;
  normals: Int8Array | Float32Array;
  uv: Uint16Array | Float32Array | null;
  indices: Uint16Array;
  image: string | Uint8Array | null;
  // tx,ty,tz, sx,sy,sz, r,g,b,a, metal,rough, er,eg,eb,strength,
  // specR,specG,specB, clearcoat (-1 = off), coat roughness, alpha cutoff
  values: Float32Array;
}

export class InvalidBinaryTileError extends Error {
  constructor(cause?: unknown) {
    super('Invalid BCT1 tile', { cause });
  }
}

const utf8 = new TextDecoder('utf-8', { fatal: true });
function valid(ok: unknown): asserts ok {
  if (!ok) throw new InvalidBinaryTileError();
}

/** Validate every slice before creating anything in the scene. */
export function readBinaryTile(buffer: ArrayBuffer): TilePart[] {
  try {
    return parseBinaryTile(buffer);
  } catch (error) {
    if (error instanceof InvalidBinaryTileError) throw error;
    // Fatal UTF-8 decoding and misaligned typed views throw native errors.
    throw new InvalidBinaryTileError(error);
  }
}

function parseBinaryTile(buffer: ArrayBuffer): TilePart[] {
  valid(isBinaryTile(buffer) && buffer.byteLength <= MAX_PACKET_BYTES);
  const header = new Uint32Array(buffer, 0, HEADER_WORDS);
  const count = header[2]!,
    body = header[3]!,
    directory = (HEADER_WORDS + count * ROW_WORDS) * 4;
  valid(
    header[1] === buffer.byteLength &&
      count > 0 &&
      count <= MAX_MESHES &&
      body >= directory &&
      body <= buffer.byteLength &&
      body % 4 === 0,
  );
  const bytes = new Uint8Array(buffer);
  const nameAt = (position: number) => {
    valid(position >= directory && position < body);
    const end = bytes
      .subarray(0, Math.min(body, position + MAX_NAME_BYTES + 1))
      .indexOf(0, position);
    valid(end > position && end < body && end - position <= MAX_NAME_BYTES);
    return utf8.decode(bytes.subarray(position, end));
  };
  const start = (offset: number, n: number) => {
    valid(offset >= body && offset + n <= buffer.byteLength);
    return offset;
  };
  const parts: TilePart[] = [];
  const owners = new Map<number, TilePart>();
  let referenced = 0;
  for (let i = 0; i < count; i++) {
    const offset = (HEADER_WORDS + i * ROW_WORDS) * 4;
    const row = new Uint32Array(buffer, offset, ROW_FIELDS);
    const vertices = row[2]!,
      indices = row[3]!,
      flags = row[8]!;
    valid(vertices > 0 && vertices <= 65536 && indices > 0 && indices % 3 === 0 && flags < 64);
    const packed = flags & TileFlag.packed;
    // Aliased slices must not multiply the amount of CPU validation or GPU upload work.
    const uvSize = row[6] ? (flags & TileFlag.shortUv ? 4 : 8) : 0;
    referenced += vertices * ((packed ? 12 : 24) + uvSize) + indices * 2;
    valid(referenced <= MAX_PACKET_BYTES);
    const values = new Float32Array(buffer, offset + ROW_FIELDS * 4, ROW_WORDS - ROW_FIELDS);
    valid(values.every(Number.isFinite));
    const tex = row[9]!,
      length = row[10]!;
    const image = length
      ? new Uint8Array(buffer, start(tex, length), length)
      : tex
        ? nameAt(tex)
        : null;
    if (typeof image === 'string')
      valid(/^atlases\/[0-9a-f]{16}\.(?:jpg|jpeg|webp|png)$/.test(image));
    const part: TilePart = {
      name: nameAt(row[0]!),
      material: nameAt(row[1]!),
      flags,
      values,
      image,
      surface: row[11]!,
      positions: packed
        ? new Int16Array(buffer, start(row[4]!, vertices * 8), vertices * 4)
        : new Float32Array(buffer, start(row[4]!, vertices * 12), vertices * 3),
      normals: packed
        ? new Int8Array(buffer, start(row[5]!, vertices * 4), vertices * 4)
        : new Float32Array(buffer, start(row[5]!, vertices * 12), vertices * 3),
      uv: !row[6]
        ? null
        : flags & TileFlag.shortUv
          ? new Uint16Array(buffer, start(row[6], vertices * 4), vertices * 2)
          : new Float32Array(buffer, start(row[6], vertices * 8), vertices * 2),
      indices: new Uint16Array(buffer, start(row[7]!, indices * 2), indices),
    };
    valid(part.surface < MAX_MESHES);
    const owner = owners.get(part.surface);
    if (owner) {
      const prev = owner.image;
      const sameImage =
        prev instanceof Uint8Array && image instanceof Uint8Array
          ? prev.byteOffset === image.byteOffset && prev.byteLength === image.byteLength
          : prev === image;
      valid(
        sameImage &&
          owner.material === part.material &&
          (owner.flags & ~(TileFlag.packed | TileFlag.shortUv)) ===
            (part.flags & ~(TileFlag.packed | TileFlag.shortUv)) &&
          values.every((n, j) => j < 6 || owner.values[j] === n),
      );
    } else owners.set(part.surface, part);
    for (const attr of [part.positions, part.normals, part.uv]) {
      if (attr instanceof Float32Array)
        for (let k = 0; k < attr.length; k++) valid(Number.isFinite(attr[k]));
    }
    for (let k = 0; k < part.indices.length; k++) valid(part.indices[k]! < vertices);
    parts.push(part);
  }
  return parts;
}
