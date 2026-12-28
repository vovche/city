// Force the same path as an older browser with a usable WebGL 1 context. Before the fallback,
// Babylon waited at 98% for a crowd shader that never linked.
import { expect } from 'bun:test';
import type { Browser } from 'playwright-core';
import { PREVIEW_URL } from '../../tools/shots';

export async function checkWebGL1(browser: Browser, extensions: boolean) {
  const page = await browser.newPage({ viewport: { width: 896, height: 414 }, hasTouch: true });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', message => {
    if (/WebGL: INVALID|Unable to compile effect/.test(message.text())) errors.push(message.text());
  });
  try {
    await page.addInitScript(withExtensions => {
      const canvas = HTMLCanvasElement.prototype;
      canvas.getContext = new Proxy(canvas.getContext, {
        apply(target, el: HTMLCanvasElement, args) {
          if (el.id === 'scene' && args[0].includes('webgl2')) return null;
          return Reflect.apply(target, el, args);
        },
      });
      if (withExtensions) return;
      const gl = WebGLRenderingContext.prototype;
      gl.getExtension = new Proxy(gl.getExtension, {
        apply(target, ctx, args) {
          if (['OES_standard_derivatives', 'EXT_shader_texture_lod'].includes(args[0])) return null;
          return Reflect.apply(target, ctx, args);
        },
      });
    }, extensions);
    const quality = extensions ? 'high' : 'low';
    await page.goto(
      `${PREVIEW_URL}/drive?webgpu=0&date=06-15&weather=clear&time=day&touch=1&quality=${quality}`,
    );
    await page.waitForFunction(
      () => window.__bell?.city?.()?.mode === 'driving' && !document.querySelector('#bell-loading'),
      undefined,
      { timeout: 90_000 },
    );
    const result = await page.evaluate(async () => {
      const game = window.__bell!;
      await game.ready;
      await new Promise(requestAnimationFrame);
      const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
      return {
        version: canvas.getContext('webgl') instanceof WebGLRenderingContext,
        errors: game.errors,
        shaders: game.shaderErrors(),
      };
    });
    expect(result).toEqual({ version: true, errors: [], shaders: [] });
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
}
