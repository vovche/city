// The looks of all loaded pages as rows of one float texture. A page owns a run of rows; its
// vertices count from the first one, so workers never need to agree on numbers.
import { LOOK_KIND } from './look-kinds';
import { lookRule } from './look-rules';
import type { PageLook } from './page-format';
import { ROOM_TRAIT_BASE } from './shop-sheet';

/** Texels per look, and looks per line of the texture. */
export const LOOK_TEXELS = 3;
export const LOOKS_PER_LINE = 64;
/** Rows for a town whose landmarks bring thousands of materials; the texture takes 768 KB. */
const LINES = 256;
const CAPACITY = LOOKS_PER_LINE * LINES;
const FLOATS = LOOK_TEXELS * 4;

/** Where a scanned surface sits in the arrays and what it looks like on average. */
export interface SurfaceEntry {
  layer: number;
  /** Metres one repeat covers. */
  sizeM: number;
  /** Average linear colour of its picture. */
  mean: readonly [number, number, number];
  /** Its average roughness. */
  rough: number;
}

/** Share of the scan in the roughness of a surface; the rest is up to the look rules. */
const SCANNED_ROUGHNESS = 0.7;

export interface LookSources {
  surface(name: string): SurfaceEntry;
  /** Layer of a picture of the map package; asks for it when it is not there yet. */
  picture(url: string): number;
  /** Omitted when the shader skips room interiors. */
  shopRooms?(): number;
}

export const LOOK_GLSL = `
uniform highp sampler2D uLooks;
struct Look { vec3 tint; float layer; float repeats; float rough; float kind; float relief; vec3 glow; float ownUv; float trait; };
Look lookAt(int row) {
  ivec2 at = ivec2((row % ${LOOKS_PER_LINE}) * ${LOOK_TEXELS}, row / ${LOOKS_PER_LINE});
  vec4 a = texelFetch(uLooks, at, 0);
  vec4 b = texelFetch(uLooks, at + ivec2(1, 0), 0);
  vec4 c = texelFetch(uLooks, at + ivec2(2, 0), 0);
  return Look(a.rgb, a.a, b.x, b.y, b.z, b.w, c.rgb, mod(c.a, 2.0), floor(c.a * 0.5));
}
`;

/** The numbers of one look, in the order `lookAt` reads them. */
export function lookFloats(look: PageLook, sources: LookSources): number[] {
  const { kind, surface, tone, rough, ownUv, relief = 1, trait = 0 } = lookRule(look);
  const [r, g, b] = look.colour;
  // The shader lays scans of its own choice on these: it wants plain metres.
  const drawn = kind === LOOK_KIND.kit || kind === LOOK_KIND.fence || kind === LOOK_KIND.house;
  if (kind === LOOK_KIND.picture || (drawn && look.image))
    return [r, g, b, sources.picture(look.image!), 1, rough, kind, relief, ...look.glow, 2 * trait];
  const entry = sources.surface(surface);
  const detail =
    look.shopRooms && sources.shopRooms ? ROOM_TRAIT_BASE + sources.shopRooms() : trait;
  const roughness = ownUv ? entry.rough : rough + (entry.rough - rough) * SCANNED_ROUGHNESS;
  const wanted = tone === 'scan' ? entry.mean : tone === 'paint' ? [r, g, b] : tone;
  const tint = entry.mean.map((mean, i) => wanted[i]! / Math.max(mean, 0.004));
  return [
    ...tint,
    entry.layer,
    1 / entry.sizeM,
    roughness,
    kind,
    relief,
    ...look.glow,
    Number(ownUv ?? false) + 2 * detail,
  ];
}

export interface LookTable {
  readonly texture: WebGLTexture;
  /** Writes the looks of a page and returns the number of its first row. */
  add(looks: readonly PageLook[]): number;
  remove(first: number, count: number): void;
}

export function createLookTable(gl: WebGL2RenderingContext, sources: LookSources): LookTable {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, LOOKS_PER_LINE * LOOK_TEXELS, LINES);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const taken = new Uint8Array(CAPACITY);

  function reserve(count: number): number {
    for (let first = 0, run = 0; first + run < CAPACITY;) {
      if (taken[first + run]) {
        first += run + 1;
        run = 0;
      } else if (++run === count) {
        taken.fill(1, first, first + count);
        return first;
      }
    }
    throw new Error('The table of looks is full');
  }
  return {
    texture,
    add(looks) {
      if (!looks.length) return 0;
      const first = reserve(looks.length);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      for (let done = 0; done < looks.length;) {
        const row = first + done;
        const line = Math.floor(row / LOOKS_PER_LINE);
        const from = row % LOOKS_PER_LINE;
        const count = Math.min(looks.length - done, LOOKS_PER_LINE - from);
        const floats = new Float32Array(count * FLOATS);
        for (let i = 0; i < count; i++)
          floats.set(lookFloats(looks[done + i]!, sources), i * FLOATS);
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          from * LOOK_TEXELS,
          line,
          count * LOOK_TEXELS,
          1,
          gl.RGBA,
          gl.FLOAT,
          floats,
        );
        done += count;
      }
      return first;
    },
    remove: (first, count) => void taken.fill(0, first, first + count),
  };
}
