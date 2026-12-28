// The survey can start on any frame. Its shader must always be available, but even an empty
// discard loop can prevent early depth rejection of the land hidden under the town.
import { createCityProgram, createLateProgram } from '../city-layer';
import type { GlProgram } from '../gl-program';
import type { LandLayerOptions } from './land-layer';
import { LAND_CUTOUT_LIMIT, LAND_FRAGMENT, LAND_VERTEX } from './land-shaders';

export function createLandPrograms({
  context,
  pink,
  cutouts,
  onProblem,
}: Pick<LandLayerOptions, 'context' | 'pink' | 'cutouts' | 'onProblem'>) {
  const { gl, raw, lean } = context;
  const land = {
    name: 'far land',
    vertex: LAND_VERTEX,
    fragment: LAND_FRAGMENT,
    // The haze that hides the end of the loaded tiles must not hide what lies behind them.
    defines: ['BEYOND_EDGE', ...(pink ? ['SHOW_LAND'] : [])],
  };
  const full = raw(() =>
    createCityProgram(
      context,
      cutouts ? { ...land, defines: [...land.defines, 'SURVEY_CUTOUTS'] } : land,
    ),
  );
  let plain: GlProgram | undefined;
  let wanted = !lean && !!cutouts;
  let disposed = false;

  function withoutSurvey() {
    try {
      if (plain?.ready()) return plain;
    } catch (error) {
      plain?.dispose();
      plain = undefined;
      onProblem(`Далекі краєвиди: ${String(error)}`);
    }
    return full;
  }

  // Start the optional link outside the draw, only after the pictures have arrived.
  function prepare() {
    if (disposed || !gl.getExtension('KHR_parallel_shader_compile')) return;
    plain = createLateProgram(context, land);
    raw(withoutSurvey);
  }

  return {
    ready: full.ready,
    bind(picturesReady: boolean) {
      const bounds = cutouts?.();
      if (wanted && picturesReady && bounds?.length === 0) {
        wanted = false;
        queueMicrotask(prepare);
      }
      const program = plain && bounds?.length === 0 ? withoutSurvey() : full;
      gl.useProgram(program.program);
      if (bounds && program === full) {
        const count = bounds.length / 4;
        if (count > LAND_CUTOUT_LIMIT)
          throw new Error('Survey cutouts exceed the far-land capacity');
        gl.uniform1i(program.uniform('uLandCutoutCount'), count);
        if (count) gl.uniform4fv(program.uniform('uLandCutouts[0]'), bounds);
      }
      return program;
    },
    dispose() {
      disposed = true;
      plain?.dispose();
      full.dispose();
    },
  };
}
