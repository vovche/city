// Where cars and people have just been: a small picture that wraps round every 64 m. Grass lies
// down in it and stands up again within half a minute.
import { resetUnpacking } from '../city/gl-program';

/** Texels along a side, a power of two, and the side of a texel, m. */
const SIDE = 128;
const TEXEL_M = 0.5;
/** Beyond this distance the picture repeats itself, m. */
const REACH_M = 30;
/** How often grass gets up a little, s, and by how much of 255. */
const RISE_SECONDS = 0.25;
const RISE_STEP = 2;

/** 0 = as it grew, 1 = flat. `far`: distance from the eye, m. */
export const PRESSED_GLSL = `
uniform sampler2D uPressed;
float pressedAt(vec2 xz, float far) {
  if (far > ${REACH_M.toFixed(1)}) return 0.0;
  return textureLod(uPressed, xz / ${(SIDE * TEXEL_M).toFixed(1)}, 0.0).r;
}
`;

/** A box on the ground: middle in metres, yaw 0 looks to -z, half sizes in metres. */
export type Press = (
  x: number,
  z: number,
  yaw: number,
  halfWidth: number,
  halfLength: number,
) => void;

/** Marks a box in the wrapped picture; the rim is soft over one texel. Exported for its test. */
export function pressBox(
  texels: Uint8Array,
  ...[x, z, yaw, halfWidth, halfLength]: Parameters<Press>
): boolean {
  const reach = Math.hypot(halfWidth, halfLength) + TEXEL_M;
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  let changed = false;
  for (let iz = Math.floor((z - reach) / TEXEL_M); iz <= (z + reach) / TEXEL_M; iz++)
    for (let ix = Math.floor((x - reach) / TEXEL_M); ix <= (x + reach) / TEXEL_M; ix++) {
      const dx = (ix + 0.5) * TEXEL_M - x;
      const dz = (iz + 0.5) * TEXEL_M - z;
      const outside = Math.max(
        Math.abs(dx * cos - dz * sin) - halfWidth,
        Math.abs(dx * sin + dz * cos) - halfLength,
      );
      const value = Math.round(255 * Math.min(1, Math.max(0, 1 - outside / TEXEL_M)));
      const at = (iz & (SIDE - 1)) * SIDE + (ix & (SIDE - 1));
      if (value <= texels[at]!) continue;
      texels[at] = value;
      changed = true;
    }
  return changed;
}

export interface PressedGrass {
  readonly texture: WebGLTexture;
  readonly press: Press;
  /** Uploads what changed; inside the frame, binds `unit`. */
  update(seconds: number, unit: number): void;
  dispose(): void;
}

export function createPressedGrass(gl: WebGL2RenderingContext): PressedGrass {
  const texels = new Uint8Array(SIDE * SIDE);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, SIDE, SIDE);
  for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR);
  let dirty = true;
  let lying = false;
  let rises = 0;
  return {
    texture,
    press(x, z, yaw, halfWidth, halfLength) {
      if (!pressBox(texels, x, z, yaw, halfWidth, halfLength)) return;
      dirty = lying = true;
    },
    update(seconds, unit) {
      if (lying && seconds - rises > RISE_SECONDS) {
        rises = seconds;
        lying = false;
        for (let i = 0; i < texels.length; i++) {
          if (!texels[i]) continue;
          texels[i] = Math.max(0, texels[i]! - RISE_STEP);
          lying = true;
        }
        dirty = true;
      }
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (!dirty) return;
      dirty = false;
      resetUnpacking(gl);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SIDE, SIDE, gl.RED, gl.UNSIGNED_BYTE, texels);
      resetUnpacking(gl);
    },
    dispose: () => gl.deleteTexture(texture),
  };
}
