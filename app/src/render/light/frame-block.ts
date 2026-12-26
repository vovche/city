// The light and the camera of one frame as one uniform block. Every program that draws the town,
// and every Babylon material through the light plugin, reads the same numbers from here.

/** Places of the fields in the block, in floats. */
export const FRAME = {
  viewProjection: 0,
  sunProjection: 16,
  eye: 32,
  sun: 36,
  sunLight: 40,
  zenith: 44,
  horizon: 48,
  halo: 52,
  bounce: 56,
  ambient: 60,
  map: 96,
  right: 100,
  up: 104,
  lamps: 108,
  misc: 112,
  cover: 116,
  sky: 128,
  beamAt: 132,
  beamTo: 136,
  moon: 140,
  moonSun: 144,
  snow: 148,
  season: 172,
} as const;
export const FRAME_FLOATS = 176;

export function writeVec4(
  values: Float32Array,
  at: number,
  xyz: ArrayLike<number>,
  w: number,
): void {
  for (let k = 0; k < 3; k++) values[at + k] = xyz[k]!;
  values[at + 3] = w;
}

/** Positions in shaders are metres from the eye: a float has no digits to spare 5 km out. */
export const FRAME_GLSL = `
layout(std140) uniform CityFrame {
  mat4 uViewProjection; // of positions relative to the eye
  mat4 uSunProjection;  // relative to the eye -> near sun map
  vec4 uEye;       // eye, time s
  vec4 uSun;       // direction to the sun or moon, night 0..1
  vec4 uSunLight;  // light on a surface that faces the sun, 1
  vec4 uZenith;    // sky overhead, clear-air loss per m on the way to the ground
  vec4 uHorizon;   // sky at the horizon, haze per m on the way to the ground (air.ts)
  vec4 uHalo;      // glow around the sun, wetness 0..1
  vec4 uBounce;    // light from the sunlit ground, cloud cover 0..1
  vec4 uAmbient[9];
  vec4 uMap;       // light map: x0, z0, 1 / size, metres of ground height in blue
  vec4 uRight;     // camera right, depth of one pixel (see the ground levels)
  vec4 uUp;        // camera up, hidden layers as bits
  vec4 uLamps;     // near window of the lamp map: x0, z0, 1 / size, strength
  vec4 uMisc;      // reach of small things m, reach of the relief m, 1 / side of the near sun map, end of the loaded town m
  vec4 uCover[3];  // levels of the ground map: m per texel, 0, 1 / size, reach around the eye m
  vec4 uSky;       // picture of the sky: its turn, level of a rough mirror, share 0..1, light of the disc of the sun
  vec4 uBeamAt;    // headlights of the player: place on the road under them, strength
  vec4 uBeamTo;    // their direction x, z, slope of the road ahead, strength of other cars'
  vec4 uMoon;      // direction to the moon, lit share of its disc (0: none)
  vec4 uMoonSun;   // direction to the sun under the horizon, 0
  vec4 uSnow[6];    // discs of lying snow: x, z, radius m, amount (render/snow.ts)
  vec4 uSeason;    // winter 0 or 1, 0, 0, 0 (season/state.ts)
};
`;

/** The block on the GPU at a binding point Babylon does not use. */
export interface FrameBlock {
  readonly values: Float32Array;
  readonly binding: number;
  upload(): void;
  bind(): void;
  /** Connects the block of a linked program, once per program. */
  connect(program: WebGLProgram): void;
  dispose(): void;
}

export function createFrameBlock(gl: WebGL2RenderingContext): FrameBlock {
  const values = new Float32Array(FRAME_FLOATS);
  // Babylon counts its bindings up from 0.
  const binding = (gl.getParameter(gl.MAX_UNIFORM_BUFFER_BINDINGS) as number) - 1;
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
  gl.bufferData(gl.UNIFORM_BUFFER, values.byteLength, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.UNIFORM_BUFFER, null);
  return {
    values,
    binding,
    upload() {
      gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, values);
      gl.bindBuffer(gl.UNIFORM_BUFFER, null);
    },
    bind: () => gl.bindBufferBase(gl.UNIFORM_BUFFER, binding, buffer),
    connect(program) {
      const index = gl.getUniformBlockIndex(program, 'CityFrame');
      if (index !== gl.INVALID_INDEX) gl.uniformBlockBinding(program, index, binding);
    },
    dispose: () => gl.deleteBuffer(buffer),
  };
}
