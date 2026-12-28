// Small helpers over raw WebGL2: programs that link in the background, one full-screen draw.

export interface GlProgram {
  readonly program: WebGLProgram;
  /** True once it is linked and its samplers are wired; throws when the driver refused it. */
  ready(): boolean;
  uniform(name: string): WebGLUniformLocation | null;
  /** Also safe before the link has completed. */
  dispose(): void;
}

export interface ProgramSource {
  name: string;
  vertex: string;
  fragment: string;
  defines?: readonly string[];
  /** Texture unit of every sampler. */
  units?: Readonly<Record<string, number>>;
}

const HEADER = '#version 300 es\n';

const withDefines = (source: string, defines: readonly string[]): string =>
  source.replace(HEADER, HEADER + defines.map(name => `#define ${name}\n`).join(''));

function startLink(
  gl: WebGL2RenderingContext,
  { name, vertex, fragment, defines = [] }: ProgramSource,
) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const program = gl.createProgram();
  const shaders: WebGLShader[] = [];
  function releaseShaders() {
    for (const shader of shaders) gl.deleteShader(shader);
    shaders.length = 0;
  }
  try {
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      shaders.push(shader);
      gl.shaderSource(shader, withDefines(source, defines));
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
  } catch (error) {
    releaseShaders();
    gl.deleteProgram(program);
    throw error;
  }
  return {
    program,
    releaseShaders,
    complete: (): boolean =>
      !parallel || gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR),
    check(): void {
      try {
        if (gl.getProgramParameter(program, gl.LINK_STATUS)) return;
        const log = shaders.map(s => gl.getShaderInfoLog(s) ?? '').join('\n');
        throw new Error(`Shader «${name}»: ${log}${gl.getProgramInfoLog(program) ?? ''}`);
      } finally {
        releaseShaders();
      }
    },
  };
}

export function createProgram(
  gl: WebGL2RenderingContext,
  source: ProgramSource,
  onLinked: (program: WebGLProgram) => void = () => {},
): GlProgram {
  const link = startLink(gl, source);
  const { program, check, complete } = link;
  const { units = {} } = source;
  const places = new Map<string, WebGLUniformLocation | null>();
  let linked = false;
  return {
    program,
    ready() {
      if (linked) return true;
      if (!complete()) return false;
      check();
      linked = true;
      gl.useProgram(program);
      for (const [sampler, unit] of Object.entries(units))
        gl.uniform1i(gl.getUniformLocation(program, sampler), unit);
      onLinked(program);
      return true;
    },
    uniform(uniform) {
      let place = places.get(uniform);
      if (place === undefined)
        places.set(uniform, (place = gl.getUniformLocation(program, uniform)));
      return place;
    },
    dispose() {
      if (linked) gl.deleteProgram(program);
      else {
        link.releaseShaders();
        releaseProgram(gl, link);
      }
    },
  };
}

export const FULLSCREEN_VERTEX = `#version 300 es
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);
}`;

/** Babylon leaves its own unpacking settings behind; ours are: rows tight to 4 bytes, untouched. */
export function resetUnpacking(gl: WebGL2RenderingContext): void {
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
}

const RELEASE_POLL_MS = 16;
const RELEASE_LIMIT_MS = 2_000;

// Synchronous LINK_STATUS can return before Chrome finishes its queued KHR query. Deleting
// the program in between leaves that query reading a dead handle. Only cleanup has to wait.
function releaseProgram(gl: WebGL2RenderingContext, link: ReturnType<typeof startLink>): void {
  const until = performance.now() + RELEASE_LIMIT_MS;
  const release = (): void => {
    if (gl.isContextLost()) return;
    if (link.complete() || performance.now() >= until) gl.deleteProgram(link.program);
    else setTimeout(release, RELEASE_POLL_MS);
  };
  release();
}

interface FullscreenTarget {
  target: WebGLTexture;
  width: number;
  height: number;
}

/** One-off bake while the game loads. */
export function runFullscreen(
  gl: WebGL2RenderingContext,
  fragment: string,
  target: FullscreenTarget,
  setup: (program: WebGLProgram) => void,
): void {
  const link = startLink(gl, { name: 'bake', vertex: FULLSCREEN_VERTEX, fragment });
  try {
    link.check();
    drawFullscreen(gl, link.program, target, setup);
  } finally {
    releaseProgram(gl, link);
  }
}

/** Draws one triangle over a whole texture with an already linked program. */
export function drawFullscreen(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  { target, width, height }: FullscreenTarget,
  setup: (program: WebGLProgram) => void,
): void {
  const frame = gl.createFramebuffer();
  const vertices = gl.createVertexArray();
  try {
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
    gl.viewport(0, 0, width, height);
    for (const state of [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST])
      gl.disable(state);
    gl.colorMask(true, true, true, true);
    gl.useProgram(program);
    setup(program);
    gl.bindVertexArray(vertices);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  } finally {
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(null);
    gl.deleteVertexArray(vertices);
    gl.deleteFramebuffer(frame);
  }
}
