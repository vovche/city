import { expect, test } from 'bun:test';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { readCarFile } from '../../src/render/cars/car-file';
import { decodeCarPicture } from '../../src/render/cars/car-picture';
import { decodeMeshoptGlb } from '../../src/render/tile-decode';

const plain = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as const;

async function file(name: string) {
  const glb = await Bun.file(
    `${import.meta.dir}/../../public/assets/cars/${name}.glb`,
  ).arrayBuffer();
  return readCarFile(await decodeMeshoptGlb(glb, MeshoptDecoder)).picture!;
}

function decoder(width: number, height: number) {
  const calls: ImageBitmapOptions[] = [];
  const closed: ImageBitmap[] = [];
  return {
    calls,
    closed,
    async decode(_: Blob, options: ImageBitmapOptions) {
      calls.push(options);
      return {
        width,
        height,
        close() {
          closed.push(this);
        },
      } as ImageBitmap;
    },
  };
}

test('the worker decodes embedded bus and van pictures directly at phone size', async () => {
  for (const [name, width, height, resizeWidth, resizeHeight] of [
    ['bogdan', 1536, 832, 512, 277],
    ['gazelle', 1024, 1088, 482, 512],
  ] as const) {
    const source = await file(name);
    expect(source.bytes.byteOffset).toBeGreaterThan(0);
    const { decode, calls, closed } = decoder(width, height);
    await decodeCarPicture(source, 512, decode);
    expect(calls).toEqual([{ ...plain, resizeWidth, resizeHeight, resizeQuality: 'high' }]);
    expect(closed).toHaveLength(0);
  }
});

test('pictures that fit keep their unscaled bitmap', async () => {
  const { decode, calls, closed } = decoder(456, 64);
  await decodeCarPicture(await file('samara'), 512, decode);
  expect(calls).toEqual([plain]);
  expect(closed).toHaveLength(0);
});

test('EXIF orientation leaves sizing to the decoder and releases the temporary bitmap', async () => {
  const source = await file('bogdan');
  source.bytes[20] = 0x18; // alpha and EXIF
  const { decode, calls, closed } = decoder(832, 1536);
  const image = await decodeCarPicture(source, 512, decode);
  expect(calls).toEqual([
    plain,
    { ...plain, resizeWidth: 277, resizeHeight: 512, resizeQuality: 'high' },
  ]);
  expect(closed).toHaveLength(1);
  expect(closed).not.toContain(image);
});

test('damaged headers leave the original decode error visible', async () => {
  const { bytes, type } = await file('bogdan');
  const malformed = bytes.slice();
  malformed.fill(0, 27, 30); // a height of one would round to zero
  for (const payload of [bytes.subarray(0, 20), bytes.subarray(0, 40), malformed]) {
    const failed = async (_: Blob, options: ImageBitmapOptions) => {
      expect(options).toEqual(plain);
      throw Error('bad picture');
    };
    await expect(decodeCarPicture({ bytes: payload, type }, 512, failed)).rejects.toThrow(
      'bad picture',
    );
  }
});
