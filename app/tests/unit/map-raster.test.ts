import { expect, test } from 'bun:test';
import { createMapRaster } from '../../src/ui/map-raster';
import type { MapImage } from '../../src/ui/map-image';

const picture = (width = 8192, height = width) => ({ width, height }) as MapImage;

function surfaces(available = true) {
  function surface(width: number, height: number) {
    const draws: unknown[][] = [];
    const transforms: number[][] = [];
    const canvas = { width, height, getContext: () => (available ? context : null) };
    const context = {
      canvas,
      save() {},
      restore() {},
      setTransform: (...values: number[]) => transforms.push(values),
      clearRect() {},
      drawImage: (...args: unknown[]) => draws.push(args),
    } as unknown as CanvasRenderingContext2D;
    return { canvas: context.canvas, context, draws, transforms };
  }
  const screen = surface(1440, 1200);
  const buffer = surface(0, 0);
  const raster = createMapRaster(() => buffer.canvas);
  return { screen, buffer, raster };
}

test('the visible map and its border are copied once across nearby pans and zooms', () => {
  const { screen, buffer, raster } = surfaces();
  const image = picture();
  raster.draw(screen.context, image, -1800, -1800, 4096, 2);
  raster.draw(screen.context, image, -1875, -1680, 4096, 2);
  raster.draw(screen.context, image, -3600, -3600, 8192, 2);
  expect(buffer.draws.length).toBe(1);
  expect(screen.draws.length).toBe(3);
  const [source, x, y, w, h] = buffer.draws[0]! as [MapImage, number, number, number, number];
  expect(source).toBe(image);
  expect(x).toBeLessThan(3600);
  expect(y).toBeLessThan(3360);
  expect(x + w).toBeGreaterThan(5190);
  expect(y + h).toBeGreaterThan(4800);
  expect(w * h).toBeLessThan(6_000_000);
  expect(screen.draws[0]).toEqual([buffer.canvas, -1800 + x / 2, -1800 + y / 2, w / 2, h / 2]);
  expect(screen.draws[2]).toEqual([buffer.canvas, -3600 + x, -3600 + y, w, h]);
});

test('panning to an edge never samples outside the picture, and replacing it invalidates the crop', () => {
  const { screen, buffer, raster } = surfaces();
  const image = picture();
  raster.draw(screen.context, image, 100, 50, 8192, 2);
  expect(buffer.draws[0]!.slice(0, 3)).toEqual([image, 0, 0]);
  raster.draw(screen.context, image, -8100, -8050, 8192, 2);
  const [, x, y, w, h] = buffer.draws[1]! as [MapImage, number, number, number, number];
  expect(x + w).toBe(8192);
  expect(y + h).toBe(8192);
  const next = picture();
  raster.draw(screen.context, next, -8100, -8050, 8192, 2);
  expect(buffer.draws[2]![0]).toBe(next);
  raster.clear();
  expect(buffer.canvas.width).toBe(0);
  raster.draw(screen.context, next, -8100, -8050, 8192, 2);
  expect(buffer.draws.length).toBe(4);
});

test('a zoomed-out picture is composited at screen resolution, repeated draws reuse it', () => {
  const { screen, buffer, raster } = surfaces();
  const image = picture();
  raster.draw(screen.context, image, 0, 0, 600, 2);
  raster.draw(screen.context, image, 0, 0, 600, 2);
  expect(buffer.draws).toEqual([[image, 0, 0, 600, 600]]);
  expect(buffer.transforms.at(-1)).toEqual([2, 0, 0, 2, 0, 0]);
  expect([buffer.canvas.width, buffer.canvas.height]).toEqual([1440, 1200]);
  expect(screen.draws).toEqual([
    [buffer.canvas, 0, 0],
    [buffer.canvas, 0, 0],
  ]);
  raster.draw(screen.context, image, 0, -0.5, 600, 2);
  screen.canvas.width = 1240;
  raster.draw(screen.context, image, 0, -0.5, 600, 2);
  raster.draw(screen.context, image, 0, -0.5, 600, 1);
  expect(buffer.draws.length).toBe(4);
  raster.draw(screen.context, image, 0, 0, 8192, 1);
  expect(buffer.draws.length).toBe(5);
  expect(buffer.canvas.width).toBeGreaterThan(1240);
});

test('small pictures and unavailable scratch contexts use the original drawing path', () => {
  const { screen, buffer, raster } = surfaces(false);
  const small = picture(1024);
  const image = picture();
  raster.draw(screen.context, small, 0, 0, 400, 2);
  expect(buffer.canvas.width).toBe(0);
  raster.draw(screen.context, image, 1000, 0, 600, 2);
  raster.draw(screen.context, image, 200, 0, 8192, 2);
  raster.draw(screen.context, image, 20, 20, 600, 2);
  expect(screen.draws).toEqual([
    [small, 0, 0, 400, 400],
    [image, 200, 0, 8192, 8192],
    [image, 20, 20, 600, 600],
  ]);
});
