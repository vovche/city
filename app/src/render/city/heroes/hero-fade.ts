// The moment between the light and the full model of a landmark: both are drawn, each pixel shows
// exactly one of them. Neither a hole nor a double picture can come of it.
import { DEPTH_FRAGMENT, PAGE_VERTEX } from '../shaders/page-vertex';
import { WALL_FRAGMENT } from '../shaders/wall-fragment';
import { createLateProgram, type CityContext } from '../city-layer';
import type { GlProgram } from '../gl-program';
import type { StoredPage } from '../page-store';

/** `uFade`: share of the pixels that show it, from the front of the pattern; below 0 from its back. */
const FADE_HEAD = `
uniform float uFade;
void main() {
  float order = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  if (uFade > 0.0 ? order >= uFade : order < 1.0 + uFade) discard;`;

/** The wall shader as it is, with the pattern in front. */
export const fadeFragment = (wall: string = WALL_FRAGMENT): string => {
  const main = /void main\(\) \{/;
  if (!main.test(wall)) throw new Error('The wall shader has no main()');
  return wall.replace(main, FADE_HEAD);
};

export interface HeroFade {
  ready(): boolean;
  /** Draws the thing `id` of a page; `share` as `uFade` above. */
  draw(page: StoredPage, id: string, share: number, eye: ArrayLike<number>): void;
  drawDepth(page: StoredPage, id: string, eye: ArrayLike<number>): void;
}

export function createHeroFade(context: CityContext): HeroFade {
  const { gl } = context;
  const colour = createLateProgram(context, {
    name: 'hero-fade',
    vertex: PAGE_VERTEX,
    fragment: fadeFragment(),
    defines: ['SUN_MAP'],
  });
  const depth = createLateProgram(context, {
    name: 'hero-depth',
    vertex: PAGE_VERTEX,
    fragment: DEPTH_FRAGMENT,
    defines: ['DEPTH_ONLY'],
  });

  function run(program: GlProgram, page: StoredPage, id: string, eye: ArrayLike<number>): void {
    const thing = page.things.get(id);
    if (!thing) return;
    gl.bindVertexArray(page.vertices);
    gl.uniform4f(
      program.uniform('uPage'),
      page.middleX - eye[0]!,
      -eye[1]!,
      page.middleZ - eye[2]!,
      page.firstLook,
    );
    gl.uniform4f(
      program.uniform('uCells'),
      page.cellSize,
      page.fineStep,
      page.middleX,
      page.middleZ,
    );
    gl.uniform4fv(program.uniform('uFrames'), page.frames);
    for (let i = 0; i < thing.runs.length; i++) {
      const [first, count] = thing.runs[i]!;
      gl.drawElements(gl.TRIANGLES, count, page.indexType, first * page.indexBytes);
    }
  }
  return {
    ready: () => [colour.ready(), depth.ready()].every(Boolean),
    draw(page, id, share, eye) {
      gl.useProgram(colour.program);
      gl.uniform1f(colour.uniform('uFade'), share);
      run(colour, page, id, eye);
    },
    drawDepth(page, id, eye) {
      gl.useProgram(depth.program);
      run(depth, page, id, eye);
    },
  };
}
