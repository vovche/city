// The pictures and numbers only the ground shader reads, bound right before the ground is drawn.
import type { CityContext } from '../city-layer';
import type { GlProgram } from '../gl-program';
import type { LookSources } from '../look-table';
import { LOOK_KIND } from '../look-kinds';
import type { PageLook } from '../page-format';
import { varyings } from '../shaders/page-vertex';
import { FIRST_LAYER_UNIT } from '../texture-units';
import { createEdgeMap, type CoverView } from './edge-map';
import { deckLevelGlsl } from './high-decks';
import { bakeNoiseMap } from './noise-map';
import { WALK } from './ribbons';
import { otherSurfaces } from './tones';

/** Side of the edge map, pixels: 410 m around the player, 205 m on phones. */
const EDGE_PIXELS = 1024;
const EDGE_PIXELS_LEAN = 512;

/** Units of the ground program; layers take them over again when they draw. */
export const GROUND_UNITS = {
  uEdgeMap: FIRST_LAYER_UNIT,
} as const;

/** Everything that lies, in the colours of the edge map: asphalt, slabs, trodden earth. */
export const COVER_FRAGMENT = `#version 300 es
precision highp float;
${varyings('in')}
out vec4 cover;
void main() {
  int kind = int(vLook.y + 0.5);
  bool verge = vMore.z * 255.0 > ${(WALK.slabs + WALK.verge) / 2}.0;
  cover = vec4(0.0);
  if (kind == ${LOOK_KIND.asphalt} || kind == ${LOOK_KIND.mainRoad} || kind == ${LOOK_KIND.marking}
      || kind == ${LOOK_KIND.raisedCrossing} || kind == ${LOOK_KIND.cobbles}) cover.r = 1.0;
  else if (kind == ${LOOK_KIND.earth}) cover.b = 1.0;
  // A verge fades into the lawn by itself.
  else if (kind == ${LOOK_KIND.paving} && !verge) cover.g = 1.0;${deckLevelGlsl()}
}`;

export interface GroundMaps {
  /** The irregularity everything on the ground shares; null on phones. */
  readonly noise: WebGLTexture | null;
  /** Binds the pictures and numbers to the program of the ground, which is in use. */
  bind(program: GlProgram): void;
  /** Off-screen work of a frame; true when it changed the state of the GL. */
  update(eye: ArrayLike<number>, revision: number, draw: (view: CoverView) => void): boolean;
  /** Learns from the materials of a page what the map brings itself. */
  learn(looks: readonly PageLook[]): void;
  dispose(): void;
}

export function createGroundMaps(
  { gl, lean }: CityContext,
  surface: LookSources['surface'],
  wet: number,
): GroundMaps {
  const edges = createEdgeMap(gl, lean ? EDGE_PIXELS_LEAN : EDGE_PIXELS);
  const noise = lean ? null : bakeNoiseMap(gl);
  const others = otherSurfaces(surface);
  let ownKerbs = 0;
  return {
    noise,
    bind(program) {
      gl.activeTexture(gl.TEXTURE0 + GROUND_UNITS.uEdgeMap);
      gl.bindTexture(gl.TEXTURE_2D, edges.texture);
      const [x0, z0, scale, drawn] = edges.window as unknown as [number, number, number, number];
      gl.uniform4f(program.uniform('uEdgeWindow'), x0, z0, scale, drawn * edges.reachM);
      gl.uniform4fv(program.uniform('uOther'), others);
      gl.uniform4f(program.uniform('uGroundMode'), ownKerbs, wet, edges.eyeM, 0);
    },
    update: edges.update,
    learn(looks) {
      if (looks.some(({ name }) => name.startsWith('kerb'))) ownKerbs = 1;
    },
    dispose() {
      edges.dispose();
      gl.deleteTexture(noise);
    },
  };
}
