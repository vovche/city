// `?debug=swatches`: every scanned surface as a board of 8 x 8 repeats at its real size, high above
// the town in the light of the game. Lying ones first, the same ones standing behind them. For
// judging repeats, scale, colour and relief; app/docs/surfaces.md says where to stand.
import { createCityProgram, type CityContext, type CityLayer } from './city-layer';
import type { SurfaceEntry } from './look-table';
import { FRAME_GLSL } from '../light/frame-block';
import { SKY_GLSL } from '../light/light-glsl';
import { GROUND_FRAGMENT } from './shaders/ground-fragment';
import { varyings } from './shaders/page-vertex';
import { WALL_FRAGMENT } from './shaders/wall-fragment';
import { LOOK_KIND } from './look-kinds';

const REPEATS = 8;
/** Middle of the first board, distance between boards and rows, m. */
const FIRST = { x: 0, y: 120, z: 0 };
const PITCH_M = 36;
const COLUMNS = 8;
/** The standing boards begin this far behind the lying ones, and stand higher row by row, m. */
const STANDING_BACK_M = 60;

const VERTEX = `#version 300 es
precision highp float;
precision highp int;
uniform vec4 uBoard; // middle from the eye, side
uniform vec4 uLook;  // layer, repeats per metre, roughness, kind
uniform vec3 uNormalOf;
${FRAME_GLSL}
${SKY_GLSL}
${varyings('out')}
void main() {
  vec2 corner = (vec2(gl_VertexID & 1, gl_VertexID >> 1) - 0.5) * uBoard.w;
  vec3 n = uNormalOf;
  bool lies = n.y > 0.5;
  vec3 across = lies ? vec3(1.0, 0.0, 0.0) : vec3(n.z, 0.0, -n.x);
  vec3 local = across * corner.x + (lies ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0)) * corner.y;
  vPlace = local + uBoard.xyz;
  gl_Position = uViewProjection * vec4(vPlace, 1.0);
  vNormal = n;
  vUv = corner;
  vScan = (lies ? corner : vec2(corner.x, -corner.y)) * uLook.y;
  vMore = vec4(1.0, 5.0, 0.5, 0.0);
  vAmbient = ambientLight(n);
  vTint = vec4(1.0, 1.0, 1.0, uLook.x);
  vLook = vec4(uLook.z, uLook.w, 1.0, 0.0);
  vGlow = vec3(0.0);
}`;

export function createSurfaceSwatches(
  context: CityContext,
  names: readonly string[],
  surface: (name: string) => SurfaceEntry,
): CityLayer {
  const { gl } = context;
  const defines = ['SUN_MAP'];
  const make = (name: string, fragment: string) =>
    createCityProgram(context, { name, vertex: VERTEX, fragment, defines });
  const lying = make('lying swatches', GROUND_FRAGMENT);
  const standing = make('standing swatches', WALL_FRAGMENT);
  const vertices = gl.createVertexArray();
  const boards = names.map(surface);
  return {
    ready: () => [lying.ready(), standing.ready()].every(Boolean),
    draw({ eye }) {
      gl.bindVertexArray(vertices);
      for (const program of [lying, standing]) {
        const stands = program === standing;
        gl.useProgram(program.program);
        gl.uniform3f(program.uniform('uNormalOf'), 0, stands ? 0 : 1, stands ? 1 : 0);
        boards.forEach(({ layer, sizeM, rough }, i) => {
          const row = Math.floor(i / COLUMNS);
          const side = REPEATS * sizeM;
          const y = stands ? row * PITCH_M + side / 2 : 0;
          const z = stands ? -STANDING_BACK_M : row * PITCH_M;
          const x = (i % COLUMNS) * PITCH_M;
          gl.uniform4f(
            program.uniform('uBoard'),
            FIRST.x + x - eye[0]!,
            FIRST.y + y - eye[1]!,
            FIRST.z + z - eye[2]!,
            side,
          );
          const kind = names[i]!.startsWith('grass') ? LOOK_KIND.lawn : LOOK_KIND.surface;
          gl.uniform4f(program.uniform('uLook'), layer, 1 / sizeM, rough, kind);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        });
      }
      gl.bindVertexArray(null);
    },
    dispose() {
      gl.deleteVertexArray(vertices);
      gl.deleteProgram(lying.program);
      gl.deleteProgram(standing.program);
    },
  };
}
