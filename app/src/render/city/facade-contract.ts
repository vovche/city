// Walls whose windows the shader draws: how a material name and a texture coordinate say what
// stands where. The map package and the worker (wall-coordinates.ts) write it, the wall shader
// reads it.

/** Material names `facade_<style>__<rrggbb>`. */
export const FACADE_STYLES = ['panel', 'brick', 'silicate', 'plaster', 'hall', 'cottage'] as const;
export type FacadeStyle = (typeof FACADE_STYLES)[number];

/** The scanned surface a style is made of. */
export const FACADE_SURFACE: Readonly<Record<FacadeStyle, string>> = {
  panel: 'panel_concrete',
  brick: 'brick_red',
  silicate: 'brick_silicate',
  plaster: 'plaster_smooth',
  hall: 'brick_painted',
  cottage: 'plaster_smooth',
};

/**
 * What a side of a building shows. u = number of the bay + `FACADE_KIND_STEP` x kind,
 * v = 1 - number of the floor. The last two are old private houses that came without windows.
 */
export const FACADE_KIND = {
  windows: 0,
  blind: 1,
  stairs: 2,
  shop: 3,
  hall: 4,
  loggias: 5,
  civic: 6,
  cottage: 7,
  cottageDoor: 8,
} as const;
export type FacadeKind = (typeof FACADE_KIND)[keyof typeof FACADE_KIND];
export const FACADE_KIND_STEP = 64;
/** The vertex shader hands both on in one number: style + this x kind. */
export const FACADE_STYLE_STEP = 8;

export const facadeU = (kind: FacadeKind, bay: number): number => kind * FACADE_KIND_STEP + bay;
export const facadeV = (floor: number): number => 1 - floor;
