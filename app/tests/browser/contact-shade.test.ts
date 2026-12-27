// Feed the real half-resolution shader an oblique, flat wall. There is nothing
// to darken it except a shallow projecting ledge in the middle.
import { expect, test } from 'bun:test';
import { AO_FRAGMENT, blurFragment } from '../../src/render/post/ambient-occlusion';
import { launchChrome } from '../../tools/shots';

test('contact shade follows ledges without striping a flat wall', async () => {
  const browser = await launchChrome();
  try {
    const page = await browser.newPage();
    const results = await page.evaluate(
      ({ shade, blur }) => {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2')!;
        function use(source: string) {
          const program = gl.createProgram()!;
          function attach(type: number, text: string) {
            const shader = gl.createShader(type)!;
            gl.shaderSource(shader, '#version 300 es\n' + text);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
              throw Error(gl.getShaderInfoLog(shader)!);
            gl.attachShader(program, shader);
          }
          attach(
            gl.VERTEX_SHADER,
            `
        out vec2 vUV;
        void main(){
          vUV=vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
          gl_Position=vec4(vUV*2.0-1.0,0.0,1.0);
        }`,
          );
          attach(
            gl.FRAGMENT_SHADER,
            'out highp vec4 shadeOut;\n' +
              source.replace('varying', 'in').replaceAll('gl_FragColor', 'shadeOut'),
          );
          gl.linkProgram(program);
          if (!gl.getProgramParameter(program, gl.LINK_STATUS))
            throw Error(gl.getProgramInfoLog(program)!);
          gl.useProgram(program);
          return program;
        }
        const program = use(shade);
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.uniform4f(gl.getUniformLocation(program, 'zpLens'), 1, 1, -1, -0.2);
        const ledges = [511, 720, 1920].map(size => {
          const half = Math.ceil(size / 2);
          canvas.width = canvas.height = half;
          gl.viewport(0, 0, half, half);
          const data = new Float32Array(size * size);
          for (let i = 0; i < data.length; i++) {
            const x = ((i % size) + 0.5) / size;
            const depth = 30 / (1.0 + 1.6 * (x - 0.5)) - (x < 0.5 ? 0.45 : 0);
            data[i] = 1 - 0.1 / depth;
          }
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, size, size, 0, gl.RED, gl.FLOAT, data);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          const rgba = new Uint8Array(half * half * 4);
          gl.readPixels(0, 0, half, half, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
          let ledge = 255,
            wall = 255;
          for (let y = 64; y < 192; y++) {
            for (let x = half / 2 - 1; x < half / 2 + 5; x++)
              ledge = Math.min(ledge, rgba[(y * half + x) * 4]!);
            for (let x = half / 2 + 35; x < half / 2 + 98; x++)
              wall = Math.min(wall, rgba[(y * half + x) * 4]!);
          }
          return { size, wall, ledge, error: gl.getError() };
        });

        // An exactly repeating 4×4 pattern on a flat surface should filter
        // to its mean. A second surface behind it must keep its own light.
        const width = 64;
        const split = 31;
        canvas.width = canvas.height = width;
        gl.viewport(0, 0, width, width);
        const filter = use(blur);
        gl.uniform2f(gl.getUniformLocation(filter, 'zpTexel'), 1 / width, 1 / width);
        const data = new Uint8Array(width * width * 2);
        for (let y = 0; y < width; y++)
          for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 2;
            data[i] = x < split ? 40 + 8 * ((x % 4) + 4 * (y % 4)) : 225;
            data[i + 1] = x < split ? 28 : 240;
          }
        // A foreground wire in front of the bright surface has no valid
        // neighbour. It must keep its own light, not divide by zero.
        const wire = 32 * width + 49;
        data[wire * 2] = 77;
        data[wire * 2 + 1] = 18;
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, width, width, 0, gl.RG, gl.UNSIGNED_BYTE, data);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const pixels = new Uint8Array(width * width * 4);
        gl.readPixels(0, 0, width, width, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        let residual = 0,
          bleed = 0,
          depthError = 0;
        for (let y = 4; y < width - 4; y++)
          for (let x = 4; x < width - 4; x++) {
            const i = (y * width + x) * 4;
            if (x < split - 2) residual = Math.max(residual, Math.abs(pixels[i]! - 100));
            if (x >= split && i !== wire * 4) bleed = Math.max(bleed, Math.abs(pixels[i]! - 225));
            depthError = Math.max(depthError, Math.abs(pixels[i + 1]! - data[i / 2 + 1]!));
          }
        return {
          ledges,
          residual,
          bleed,
          depthError,
          wire: pixels[wire * 4]!,
          error: gl.getError(),
        };
      },
      { shade: AO_FRAGMENT, blur: blurFragment(true) },
    );
    await page.close();
    for (const { size, wall, ledge, error } of results.ledges) {
      expect(error).toBe(0);
      expect(ledge).toBeLessThan(230);
      expect(wall, 'flat wall, width ' + size).toBeGreaterThan(250);
    }
    expect(results.error).toBe(0);
    expect(Math.abs(results.wire - 77), 'isolated wire').toBeLessThanOrEqual(1);
    expect(results.residual, '4 × 4 phase contrast').toBeLessThanOrEqual(2);
    expect(results.bleed, 'shadow across a depth edge').toBeLessThanOrEqual(1);
    expect(results.depthError, 'depth for the final upsample').toBeLessThanOrEqual(1);
  } finally {
    await browser.close();
  }
}, 30000);
