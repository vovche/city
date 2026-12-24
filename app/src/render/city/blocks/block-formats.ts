// Which compressed formats this GPU reads. All of them store 4 x 4 texels in 16 bytes: a quarter
// of plain pixels.

/** bc: desktops. etc: phones. plain: neither, or the driver failed the test of layer-press.ts. */
export type BlockFamily = 'bc' | 'etc' | 'plain';
/** colour: sRGB with an alpha channel. pair: two independent linear channels. */
export type LayerKind = 'colour' | 'pair';

export const BLOCK_BYTES = 16;
const PLAIN_TEXEL_BYTES = 4;

const FORMATS: Record<BlockFamily, Record<LayerKind, number>> = {
  // SRGB_ALPHA_BPTC_UNORM, RED_GREEN_RGTC2
  bc: { colour: 0x8e8d, pair: 0x8dbd },
  // SRGB8_ALPHA8_ETC2_EAC, RG11_EAC
  etc: { colour: 0x9279, pair: 0x9272 },
  // SRGB8_ALPHA8, RGBA8
  plain: { colour: 0x8c43, pair: 0x8058 },
};
const EXTENSIONS: Record<Exclude<BlockFamily, 'plain'>, readonly string[]> = {
  bc: ['EXT_texture_compression_bptc', 'EXT_texture_compression_rgtc'],
  etc: ['WEBGL_compressed_texture_etc'],
};

export const layerFormat = (family: BlockFamily, kind: LayerKind): number => FORMATS[family][kind];

/** Asks for the extensions too: a format works only after `getExtension`. */
export function chooseFamily(gl: Pick<WebGL2RenderingContext, 'getExtension'>): BlockFamily {
  for (const family of ['bc', 'etc'] as const)
    if (EXTENSIONS[family].map(name => gl.getExtension(name)).every(Boolean)) return family;
  return 'plain';
}

export const levelsOf = (side: number): number => Math.log2(side) + 1;

export interface BlockLevel {
  side: number;
  /** Blocks along a side. */
  blocks: number;
  /** Number of its first block in the run of all levels. */
  first: number;
}

/** All levels of a square layer as one run of blocks, the largest level first. */
export function blockLevels(side: number): BlockLevel[] {
  const levels: BlockLevel[] = [];
  for (let first = 0, now = side; now >= 1; now >>= 1) {
    const blocks = Math.max(1, now >> 2);
    levels.push({ side: now, blocks, first });
    first += blocks * blocks;
  }
  return levels;
}

/** GPU memory of an array with all its levels, bytes. */
export function arrayBytes(family: BlockFamily, side: number, layers: number): number {
  const levels = blockLevels(side);
  const layer =
    family === 'plain'
      ? levels.reduce((sum, level) => sum + level.side ** 2 * PLAIN_TEXEL_BYTES, 0)
      : levels.reduce((sum, level) => sum + level.blocks ** 2 * BLOCK_BYTES, 0);
  return layer * layers;
}
