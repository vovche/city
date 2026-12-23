import type { Engine } from '@babylonjs/core/Engines/engine';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Spec } from './catalog';

type Codec = 'bc7' | 'astc';
const MAGIC = [171, 75, 84, 88, 32, 50, 48, 187, 13, 10, 26, 10];
const HEADER_BYTES = 80;
const INDEX_BYTES = 24;
const BLOCK_BYTES = 16;
const UNORM = { bc7: 0x8e8c, astc: 0x93b4 };

function aligned(spec: Spec) {
  return spec.width % 4 === 0 && spec.height % 4 === 0;
}

export function chooseCodec(gl: WebGL2RenderingContext | undefined, spec: Spec): Codec | 'webp' {
  if (aligned(spec) && gl?.getExtension('EXT_texture_compression_bptc')) return 'bc7';
  return gl?.getExtension('WEBGL_compressed_texture_astc') ? 'astc' : 'webp';
}

function check(ok: boolean) {
  if (!ok) throw new Error('Unsupported or corrupt city KTX2');
}

// The pack contains single-face 2D images without supercompression. KTX2 stores
// the smallest level first, in reverse order relative to the level index.
export function parseKtx(buffer: ArrayBuffer, codec: Codec, spec: Spec) {
  const view = new DataView(buffer);
  const u = (i: number) => view.getUint32(i, true);
  const big = (i: number) => Number(view.getBigUint64(i, true));
  const bc = codec === 'bc7';
  const block = bc ? 4 : 6;
  const count = 1 + Math.floor(Math.log2(Math.max(spec.width, spec.height)));
  check(!bc || aligned(spec));
  check(MAGIC.every((byte, i) => view.getUint8(i) === byte));
  check(u(12) === (bc ? 145 : 165) + Number(spec.space === 'srgb') && u(16) === 1);
  check(u(20) === spec.width && u(24) === spec.height && !u(28) && !u(32) && u(36) === 1);
  check(u(40) === count && !u(44) && !big(64) && !big(72));
  const dfd = HEADER_BYTES + count * INDEX_BYTES;
  check(u(48) === dfd && u(52) >= 28 && u(52) % 4 === 0 && u(dfd) === u(52));
  let end = dfd + u(52);
  check(u(60) ? u(56) === end && u(60) % 4 === 0 : u(56) === 0);
  end += u(60);
  let next = buffer.byteLength;
  const mips = Array.from({ length: count }, (_, level) => {
    const index = HEADER_BYTES + level * INDEX_BYTES;
    const width = Math.max(1, spec.width >> level);
    const height = Math.max(1, spec.height >> level);
    const size = BLOCK_BYTES * Math.ceil(width / block) * Math.ceil(height / block);
    const start = big(index);
    check(big(index + 8) === size && big(index + 16) === size);
    check(start % BLOCK_BYTES === 0 && start + size === next);
    next = start;
    return { level, width, height, data: new Uint8Array(buffer, start, size) };
  });
  check(next === Math.ceil(end / BLOCK_BYTES) * BLOCK_BYTES);
  return mips;
}

export function uploadKtx(engine: Engine, buffer: ArrayBuffer, codec: Codec, spec: Spec) {
  const mips = parseKtx(buffer, codec, spec);
  const gl = engine._gl;
  const target = gl.TEXTURE_2D;
  const previous = gl.getParameter(gl.TEXTURE_BINDING_2D);
  const handle = gl.createTexture();
  if (!handle) throw new Error('Cannot allocate city texture');
  try {
    // Classic shaders consume raw color bytes even when KTX declares sRGB.
    const format = UNORM[codec];
    gl.bindTexture(target, handle);
    gl.texStorage2D(target, mips.length, format, spec.width, spec.height);
    for (const { level, width, height, data } of mips) {
      gl.compressedTexSubImage2D(target, level, 0, 0, width, height, format, data);
    }
    if (gl.getError() !== gl.NO_ERROR) throw new Error('Cannot upload city texture');
  } catch (error) {
    gl.deleteTexture(handle);
    throw error;
  } finally {
    gl.bindTexture(target, previous);
  }
  // Let Babylon manage sampler state and release the WebGL handle on disposal.
  try {
    return engine.wrapWebGLTexture(
      handle,
      true,
      Texture.TRILINEAR_SAMPLINGMODE,
      spec.width,
      spec.height,
    );
  } catch (error) {
    gl.deleteTexture(handle);
    throw error;
  }
}
