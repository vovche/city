// Pixels of the car atlases: decoding and WebP encoding through ffmpeg, area scaling, painting.
import { spawnSync } from 'node:child_process';

export interface Pixels {
  width: number;
  height: number;
  /** RGBA, 8 bits, top row first. */
  data: Uint8Array;
}

/** Visually lossless for dirt-free car paint; alpha (the paint mask) is always lossless. */
const WEBP_QUALITY = 84;
const MAX_IMAGE_BYTES = 1 << 28;

function ffmpeg(input: Uint8Array, args: string[], tool = 'ffmpeg'): Uint8Array {
  const run = spawnSync(tool, ['-v', 'error', ...args], { input, maxBuffer: MAX_IMAGE_BYTES });
  if (run.status !== 0) throw new Error(`${tool}: ${run.stderr?.toString() || run.error}`);
  return run.stdout;
}

export function decodeImage(encoded: Uint8Array): Pixels {
  const probe = ['-show_entries', 'stream=width,height', '-of', 'csv=p=0', '-i', '-'];
  const size = new TextDecoder()
    .decode(ffmpeg(encoded, probe, 'ffprobe'))
    .trim()
    .split(',');
  const raw = ffmpeg(encoded, ['-i', '-', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']);
  return { width: Number(size[0]), height: Number(size[1]), data: new Uint8Array(raw) };
}

export function encodeWebp({ width, height, data }: Pixels): Uint8Array {
  const input = ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-i', '-'];
  const codec = ['-c:v', 'libwebp', '-quality', String(WEBP_QUALITY), '-compression_level', '6'];
  return ffmpeg(data, [...input, ...codec, '-f', 'webp', '-']);
}

export function blank(width: number, height: number, rgba: readonly number[]): Pixels {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i++) data[i] = rgba[i % 4]!;
  return { width, height, data };
}

/** Texel at (u, v) with wrapping, RGB 0…255. */
export function texel({ width, height, data }: Pixels, u: number, v: number): number[] {
  const x = Math.min(width - 1, Math.floor((u - Math.floor(u)) * width));
  const y = Math.min(height - 1, Math.floor((v - Math.floor(v)) * height));
  const i = (y * width + x) * 4;
  return [data[i]!, data[i + 1]!, data[i + 2]!];
}

/** Copies `from` into a rectangle of `to`, averaging the covered source texels. */
export function drawScaled(
  to: Pixels,
  from: Pixels,
  left: number,
  top: number,
  width: number,
  height: number,
): void {
  for (let y = 0; y < height; y++) {
    const y0 = Math.floor((y * from.height) / height);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * from.height) / height));
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor((x * from.width) / width);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * from.width) / width));
      const sum = [0, 0, 0, 0];
      for (let sy = y0; sy < y1; sy++)
        for (let sx = x0; sx < x1; sx++)
          for (let c = 0; c < 4; c++) sum[c]! += from.data[(sy * from.width + sx) * 4 + c]!;
      const at = ((top + y) * to.width + left + x) * 4;
      const count = (y1 - y0) * (x1 - x0);
      for (let c = 0; c < 4; c++) to.data[at + c] = Math.round(sum[c]! / count);
    }
  }
}
