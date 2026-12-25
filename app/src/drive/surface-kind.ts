// What a wheel stands on, told by the name of the ground material of the map. The same names draw
// the picture, so what looks like a dirt road drives like one. Pure.

export const SURFACE_KINDS = ['asphalt', 'gravel', 'dirt', 'grass', 'field', 'mud'] as const;
export type SurfaceKind = (typeof SURFACE_KINDS)[number];

/** First match wins; anything else (asphalt, concrete, pavements, yards, paint) is paved. */
const RULES: readonly (readonly [RegExp, SurfaceKind])[] = [
  [/^(road_gravel|path_river_gravel)$/, 'gravel'],
  [/^(road_dirt|shoulder_dirt|path|path_river_dirt|ground_sand)$/, 'dirt'],
  [/^(ground_field_|green_meadow)/, 'field'],
  [/^ground_wet_bank$/, 'mud'],
  [/^(ground_|green_|terrain)/, 'grass'],
];
/** Merged batches of the classic renderer keep only the family: `[ground:dirt]/…`. */
const FAMILY: Readonly<Record<string, SurfaceKind>> = { dirt: 'dirt', zone: 'grass' };

export function surfaceKindOf(material: string): SurfaceKind {
  const family = /\[ground:([a-z-]+)\]/.exec(material)?.[1];
  if (family) return FAMILY[family] ?? 'asphalt';
  const name = material.replace(/^outdoor-batch\//, '').split('/')[0]!;
  return RULES.find(([pattern]) => pattern.test(name))?.[1] ?? 'asphalt';
}
