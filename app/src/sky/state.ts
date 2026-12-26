// The player's choice of the night sky, shared by the settings and whoever draws it.
export const SKY_SOURCES = ['today', 'winter', 'spring', 'summer', 'autumn'] as const;
/** `today`: the real date in Okhtyrka; else the sky of a season. */
export type SkySource = (typeof SKY_SOURCES)[number];

export const skyNow = { source: 'today' as SkySource };
