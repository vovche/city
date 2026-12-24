// A WebGL 2 that draws nothing: numbers for constants, objects for resources, no garbage in the
// calls of a frame. What a test wants to know it puts in through `over`.
export function fakeGl(over: Record<string, unknown> = {}): WebGL2RenderingContext {
  const nothing = (): undefined => undefined;
  const known: Record<string, unknown> = {
    getProgramParameter: () => true,
    getUniformBlockIndex: () => 0,
    getExtension: () => null,
    getParameter: () => 1 << 20,
    getShaderInfoLog: () => '',
    getProgramInfoLog: () => '',
    ...over,
  };
  let next = 1;
  return new Proxy(known, {
    get(gl, key: string) {
      if (key in gl) return gl[key];
      const made = /^create/.test(key)
        ? () => ({ kind: key })
        : /^[A-Z0-9_]+$/.test(key)
          ? next++
          : nothing;
      return (gl[key] = made);
    },
  }) as unknown as WebGL2RenderingContext;
}
