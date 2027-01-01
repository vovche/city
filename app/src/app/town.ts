// Which town the page plays: Okhtyrka, or another package by `?city=<id>`. Everything that is
// tied to a place of Okhtyrka asks here first; workers do not see the address and must be told.

/** A place at the end of a road out of the town, in the same world (survey-packages.json). */
export interface RoadTown {
  name: string;
  road: string;
  /** `?route=<route>` starts at the exit to it; also the folder of its package. */
  route: string;
  picture: string;
  lat: number;
  lon: number;
}

export interface Town {
  id: string;
  name: string;
  /** Genitive, for «Карта …» and «Центр …». */
  nameOf: string;
  /** Picture and lettering for the choice of a town, files of public/towns. */
  picture: string;
  sign: string;
  /** Cover of the start and the loading screen; the cover of the game when absent. */
  cover?: { landscape: string; portrait: string };
  roads?: readonly RoadTown[];
  /** Folder of the map package. */
  root: string;
  /** Folder of the pictures of the far land. */
  land: string;
  minimap: string;
  /** Folder of its own scanned surfaces (`public/assets/surfaces/<name>`), on top of the common ones. */
  surfaces?: string;
  /** Where x = 0, z = 0 lies; the same as in the map generator. */
  origin: { lat: number; lon: number };
  /** Half a side of the square with streets and houses in detail, m. */
  halfM: number;
  /** Half a side of the known country round it, m. */
  regionHalfM: number;
  /** Half a side of the finer picture of the far land, and how much of it is used, m. */
  pictureHalfM: number;
  pictureUsedM: number;
  helipad: { x: number; z: number; yaw: number };
  /** Least room between a road and a deck over it, m; 4 m when absent (traffic/bridge-height.ts). */
  overheadM?: number;
  /**
   * Under a deck this much higher the ground is no roadside, m; bridges then have no grass on their
   * pavements and no yards under their railings. Absent: as ever (render/city/ground/high-decks.ts).
   */
  highDeckM?: number;
  /** Where the fly page starts. */
  flyStart: { x: number; y: number; z: number; yaw: number; pitch: number };
}

export const OKHTYRKA: Town = {
  id: 'okhtyrka',
  name: 'Охтирка',
  nameOf: 'Охтирки',
  picture: '/towns/okhtyrka.webp',
  sign: '/towns/okhtyrka.svg',
  roads: [
    {
      name: 'Полтава',
      road: 'Н-12',
      route: 'poltava',
      picture: '/towns/poltava.webp',
      lat: 49.5883,
      lon: 34.5514,
    },
    {
      name: 'Суми',
      road: 'Н-12',
      route: 'sumy',
      picture: '/towns/sumy.webp',
      lat: 50.9077,
      lon: 34.7981,
    },
  ],
  root: '/okhtyrka',
  land: '/assets/horizon',
  // The map file keeps its name across builds; the query makes a stale local cache impossible.
  minimap: '/okhtyrka/minimap.jpg?v=23',
  origin: { lat: 50.3115386, lon: 34.8868923 },
  halfM: 4600,
  regionHalfM: 15640,
  pictureHalfM: 5120,
  pictureUsedM: 5060,
  helipad: { x: 643, z: 356, yaw: 1.05 },
  flyStart: { x: 580, y: 480, z: 1250, yaw: 0, pitch: -0.38 },
};

const KAMIANETS: Town = {
  id: 'kamianets',
  name: "Кам'янець-Подільський",
  nameOf: "Кам'янця-Подільського",
  picture: '/towns/kamianets.webp',
  sign: '/towns/kamianets.svg',
  cover: {
    landscape: '/towns/kamianets-cover.webp',
    portrait: '/towns/kamianets-cover-portrait.webp',
  },
  root: '/kamianets',
  land: '/kamianets/land',
  minimap: '/kamianets/minimap.jpg',
  surfaces: 'kamianets',
  origin: { lat: 48.6765, lon: 26.57424 },
  halfM: 2990,
  regionHalfM: 10580,
  pictureHalfM: 3200,
  pictureUsedM: 3184,
  helipad: { x: -76, z: 190, yaw: 0 },
  // A street runs 2.8 m under the hanging bridge of Zinkivtsi, and its sign says 2.5 m.
  overheadM: 2.2,
  highDeckM: 8,
  flyStart: { x: -100, y: 330, z: 1150, yaw: 0, pitch: -0.32 },
};

/** Every town of the game, in the order of the menu. A new town is one more entry here. */
export const TOWNS: readonly Town[] = [OKHTYRKA, KAMIANETS];

export function townOf(search: string): Town {
  const id = new URLSearchParams(search).get('city');
  return TOWNS.find(town => town.id === id) ?? OKHTYRKA;
}

export const TOWN: Town = townOf(globalThis.location?.search ?? '');

/** The features that live at places of Okhtyrka: its garages, buses, orders, cinema, police. */
export const AT_HOME = TOWN === OKHTYRKA;

/** Places that were chosen in Okhtyrka; another town has none of them. */
export const homeOnly = <T>(places: readonly T[]): readonly T[] => (AT_HOME ? places : []);
