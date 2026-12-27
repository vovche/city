// Babylon uses ordinary GLSL uniforms on some WebGL2 browsers, including Chrome on macOS.
// Keep those declarations in sync with the material's uniform buffer layout.
export function fragmentUniforms(
  ubo: { name: string; size: number; type: string; arraySize?: number }[],
) {
  const fragment = ubo
    .map(({ name, type, arraySize }) => {
      const extent = arraySize ? `[${arraySize}]` : '';
      return `uniform ${type} ${name}${extent};`;
    })
    .join('\n');
  return { ubo, fragment };
}
