// Small helpers over raw WebGL2: programs that link in the background, one full-screen draw.

export interface GlProgram {
  readonly program: WebGLProgram;
  /** True once it is linked and its samplers are wired; throws when the driver refused it. */
  ready(): boolean;
  uniform(name: string): WebGLUniformLocation | null;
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

export function createProgram(
  gl: WebGL2RenderingContext,
  { name, vertex, fragment, defines = [], units = {} }: ProgramSource,
  onLinked: (program: WebGLProgram) => void = () => {},
): GlProgram {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const program = gl.createProgram();
  const shaders = [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ].map(([type, source]) => {
    const shader = gl.createShader(type as number)!;
    gl.shaderSource(shader, withDefines(source as string, defines));
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  const places = new Map<string, WebGLUniformLocation | null>();
  let linked = false;
  return {
    program,
    ready() {
      if (linked) return true;
      if (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR))
        return false;
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const log = shaders.map(s => gl.getShaderInfoLog(s) ?? '').join('\n');
        throw new Error(`Shader «${name}»: ${log}${gl.getProgramInfoLog(program) ?? ''}`);
      }
      for (const shader of shaders) gl.deleteShader(shader);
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

/** Draws one triangle over a whole texture, now; for baking while the game loads. */
export function runFullscreen(
  gl: WebGL2RenderingContext,
  fragment: string,
  { target, width, height }: { target: WebGLTexture; width: number; height: number },
  setup: (program: WebGLProgram) => void,
): void {
  const { program } = createProgram(gl, { name: 'bake', vertex: FULLSCREEN_VERTEX, fragment });
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(`Bake: ${gl.getProgramInfoLog(program)}`);
  const frame = gl.createFramebuffer();
  const vertices = gl.createVertexArray();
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
  gl.bindVertexArray(null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteVertexArray(vertices);
  gl.deleteFramebuffer(frame);
  gl.deleteProgram(program);
}
