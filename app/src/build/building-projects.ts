import type { ToolOptions } from './session';

// Ordinary added[] values, so a chosen project is fully editable and works in v1 too.
export const PROJECTS = {
  house: {
    label: 'Хата',
    length: 12,
    width: 8,
    levels: 1,
    wall: 'house_brick_red',
    roof: 'roof_red',
  },
  duplex: {
    label: 'Двоповерхівка',
    length: 14,
    width: 10,
    levels: 2,
    wall: 'house_brick_white',
    roof: 'roof_brown',
  },
  shop: {
    label: 'Крамниця',
    length: 21,
    width: 12,
    levels: 1,
    wall: 'house_brick_white',
    roof: 'roof_gray',
  },
  five: {
    label: 'Хрущовка',
    length: 55,
    width: 12,
    levels: 5,
    wall: 'building_residential',
    roof: 'roof_flat',
  },
  nine: {
    label: 'Панелька',
    length: 66,
    width: 14,
    levels: 9,
    wall: 'building_apartments',
    roof: 'roof_flat',
  },
} satisfies Record<
  string,
  Pick<ToolOptions, 'length' | 'width' | 'levels' | 'wall' | 'roof'> & { label: string }
>;
export type ProjectId = keyof typeof PROJECTS;

export function matchProject(p: ToolOptions): ProjectId | undefined {
  return (Object.keys(PROJECTS) as ProjectId[]).find(key => {
    const d = PROJECTS[key];
    return (
      d.length === p.length &&
      d.width === p.width &&
      d.levels === p.levels &&
      d.wall === p.wall &&
      d.roof === p.roof
    );
  });
}
