// Material names of everything that stands. First match wins.
import { blankHouse, FACADE_STYLES, FACADE_SURFACE, type FacadeStyle } from './facade-contract';
import { GOAL_NET } from './goal-nets';
import { LOOK_KIND, SURFACE_TRAIT, type LookRule, type RuleRow } from './look-kinds';

/** Mirror colour of leaf gold, of zinc in the weather. */
const GOLD = [0.95, 0.62, 0.22] as const;
/** Paint in the colour of gold is darker and greener than the metal it stands for. */
export const gilt = (
  colour: readonly [number, number, number],
): readonly [number, number, number] => [
  0.3 * colour[0] + 0.7 * GOLD[0],
  0.3 * colour[1] + 0.7 * GOLD[1],
  0.3 * colour[2] + 0.7 * GOLD[2],
];
const ZINC = [0.5, 0.52, 0.54] as const;

/** Width of the frame the shader draws around a pane that comes without one, m. */
const FRAME_M = 0.055;

export const WALL_RULES: readonly RuleRow[] = [
  [/glass|train_window/, 'plaster_smooth', [0.02, 0.02, 0.02], 0.06, LOOK_KIND.glass],
  [/gold/, 'metal_painted', GOLD, 0.22, LOOK_KIND.metal],
  [/metal_trim|flashing|metal_antenna/, 'metal_painted', ZINC, 0.38, LOOK_KIND.metal],
  [
    /^(balcony_)?(rail|railing)$|^(fence|gate|grave)_(metal|green|blue|mesh)|grille/,
    'metal_painted',
    'paint',
    0.5,
  ],
  [/roof_slate|roof_gray|region_roof_b/, 'roof_slate', 'scan', 0.9],
  [/roof_flat|roof_cap|^roof$|station_roof/, 'roof_felt', 'scan', 0.92],
  [/roof_metal_brown/, 'roof_metal_tile', [0.14, 0.075, 0.045], 0.5],
  [/roof_metal_red/, 'roof_metal_tile', [0.24, 0.06, 0.04], 0.5],
  [/roof_metal_green/, 'roof_seam', [0.05, 0.12, 0.08], 0.5],
  [/roof_metal_blue/, 'roof_seam', [0.06, 0.12, 0.2], 0.5],
  [/roof/, 'roof_seam', 'paint', 0.5],
  [/brick_red|landmark_brick|chimney/, 'brick_red', 'scan', 0.88],
  [/brick_white|house_brick/, 'brick_silicate', 'scan', 0.88],
  [/balcony_wood|balcony_board/, 'wood_planks', 'paint', 0.8],
  [/panel|concrete|pier|balcony|foundation|plinth|patch|seam/, 'panel_concrete', 'paint', 0.88],
  // The ashlar of a viaduct; the bare rock is a scan of the town that has it.
  [/^cliff_rock/, 'limestone_rock', 'paint', 0.95],
  [/^cliff_/, 'stone_plinth', 'paint', 0.92],
  [/siding/, 'metal_profiled', 'paint', 0.6],
  [/wood|timber|fence_|gate_|photo_post/, 'wood_planks', 'paint', 0.85],
  [/metal|rail|lamp|pole|wire|ac_|bench|bin|train|grille/, 'metal_painted', 'paint', 0.5],
];

/** Large panels as they leave the factory: grey, sandy, bluish. */
const PANEL_TONES: Readonly<Record<string, readonly [number, number, number]>> = {
  a: [0.42, 0.41, 0.385],
  b: [0.47, 0.43, 0.36],
  c: [0.4, 0.42, 0.42],
};

const facade = (style: FacadeStyle, tone: LookRule['tone']): LookRule => ({
  kind: LOOK_KIND.facade,
  surface: FACADE_SURFACE[style],
  // The scan of raw concrete is a paintable grey: panels have a colour of their own.
  tone: style === 'panel' && tone === 'scan' ? PANEL_TONES['a']! : tone,
  rough: 0.88,
  relief: FACADE_STYLES.indexOf(style),
});

const sheet = (kind: LookRule['kind'], rough = 0.86): LookRule => ({
  kind,
  surface: 'plaster_smooth',
  tone: 'scan',
  rough,
  relief: 1,
});

/** Walls whose whole picture the shader draws: sheets and blank houses of old packages. */
export function drawnWall(name: string): LookRule | null {
  if (name === 'kit_atlas') return sheet(LOOK_KIND.kit);
  if (name === 'house_facade_tex') return sheet(LOOK_KIND.house);
  if (name === GOAL_NET) return { ...sheet(LOOK_KIND.net, 0.8), tone: 'paint' };
  if (name === 'fence_tex') return sheet(LOOK_KIND.fence, 0.7);
  const panels = /^panel_gray_tex(?:_([bc]))?$/.exec(name);
  if (panels) return facade('panel', PANEL_TONES[panels[1] ?? 'a']!);
  if (blankHouse(name)) return facade('cottage', 'scan');
  return null;
}

/** `facade_<style>__<rrggbb>` of new packages. */
export function facadeRule(surface: string, tone: LookRule['tone']): LookRule | null {
  const style = FACADE_STYLES.find(known => surface === `facade_${known}`);
  return style ? facade(style, tone) : null;
}

/** Gilded parts of new models are painted metal in the colour of gold. */
export const isGilded = ([r, g, b]: readonly [number, number, number]): boolean =>
  r > 0.55 && g > 0.5 * r && g < 0.85 * r && b < 0.45 * r;

/** Landmark panes stand in real frames; only the bare ones of old packages get one drawn. */
export const paneFrame = (name: string): number =>
  /^(landmark_glass|window_glass)$/.test(name) ? FRAME_M : 0;

/** Concrete poles of the streets; wooden and steel ones are never limed. */
export const LIMED_POLE = 'pole_concrete';

export const TRAIT_OF: Readonly<Record<string, NonNullable<LookRule['trait']>>> = {
  roof_slate: SURFACE_TRAIT.slate,
  roof_seam: SURFACE_TRAIT.seam,
  roof_metal_tile: SURFACE_TRAIT.tiles,
  roof_felt: SURFACE_TRAIT.felt,
  brick_red: SURFACE_TRAIT.brick,
  brick_old: SURFACE_TRAIT.brick,
  brick_silicate: SURFACE_TRAIT.brick,
  brick_painted: SURFACE_TRAIT.brick,
  panel_concrete: SURFACE_TRAIT.panel,
  panel_tile: SURFACE_TRAIT.panel,
  concrete_raw: SURFACE_TRAIT.panel,
  plaster_smooth: SURFACE_TRAIT.plaster,
  plaster_worn: SURFACE_TRAIT.plaster,
  stone_rubble: SURFACE_TRAIT.masonry,
  limestone_slab: SURFACE_TRAIT.masonry,
  plaster_old: SURFACE_TRAIT.plaster,
  roof_tin: SURFACE_TRAIT.seam,
};

/** Bare limestone of a canyon, in the tiles and in models (`cliff_rock__<rrggbb>`). */
export const ROCK = /^(far_|floor_)?cliff_rock/;
