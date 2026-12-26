// Real figures of every drivable car, for the realistic driving physics. A value marked `~` in
// its row comment is an estimate; the others come from the named source. Pure data.

export type DriveLayout = 'fwd' | 'rwd' | 'awd';

export interface CarSpec {
  /** Kerb-to-kerb turning circle (outer front wheel), m. */
  circle: number;
  /** Wheelbase and front track, m. */
  wheelbase: number;
  track: number;
  /** Kerb mass, kg. */
  mass: number;
  /** [speed km/h, seconds from standstill to it]. */
  sprint: readonly [number, number];
  /** Top speed, km/h. */
  top: number;
  /** Braking distance from 100 km/h on dry asphalt, m. */
  braking: number;
  /** Sideways grip, g; a little generous so that keys stay manageable. */
  grip: number;
  drive: DriveLayout;
  electric?: boolean;
}

const row = (
  circle: number,
  wheelbase: number,
  track: number,
  mass: number,
  sprint: CarSpec['sprint'],
  top: number,
  braking: number,
  grip: number,
  drive: DriveLayout,
  electric = false,
): CarSpec => ({ circle, wheelbase, track, mass, sprint, top, braking, grip, drive, electric });

// Wheelbase, track and grip are estimates (~) everywhere.
export const CAR_SPECS: Readonly<Record<string, CarSpec>> = {
  // circle, mass, sprint: vazbook.ru manual, auto-abc.eu; top ~, braking from its 80 km/h figure ~
  vaz2101: row(11.2, 2.42, 1.35, 955, [100, 19], 140, 60, 0.85, 'rwd'), // circle ~, mass ~
  vaz2104: row(11.2, 2.42, 1.35, 1055, [100, 18], 145, 58, 0.85, 'rwd'),
  vaz2107: row(11.2, 2.42, 1.37, 1060, [100, 17], 150, 57, 0.85, 'rwd'),
  // en.wikipedia / cars-data.com: mass, sprint, top; circle ~ (10…11.4 m listed), braking ~
  samara: row(10.4, 2.46, 1.4, 900, [100, 15], 148, 50, 0.9, 'fwd'),
  // auto.ru: sprint, top; circle ~, mass ~, braking ~
  tavria: row(10, 2.32, 1.31, 730, [100, 16.5], 140, 50, 0.85, 'fwd'),
  // all ~
  nexia: row(9.8, 2.52, 1.4, 1025, [100, 12.5], 175, 45, 0.9, 'fwd'),
  // circle: earlier check (about 10.4 m); the rest ~
  octavia: row(10.4, 2.58, 1.54, 1300, [100, 10.5], 200, 39, 1, 'fwd'),
  'octavia-combi': row(10.4, 2.68, 1.54, 1370, [100, 10.5], 200, 39, 1, 'fwd'),
  // circle: workshop-manuals.com; top: thecarspec.com; mass, sprint, braking ~
  'passat-b3': row(10.7, 2.62, 1.48, 1200, [100, 12], 173, 45, 0.9, 'fwd'),
  // circle, mass, sprint: cars.com, edmunds.com; top, braking ~
  jetta: row(11.1, 2.65, 1.54, 1333, [100, 8.6], 200, 38, 1, 'fwd'),
  // circle: carwow.co.uk; mass, sprint, top: driveduel; braking ~
  inster: row(10.6, 2.58, 1.6, 1380, [100, 10.6], 150, 39, 0.95, 'fwd', true),
  // braking: auto-motor-und-sport.de; circle 9.3…11.2 m listed; mass, sprint, top: topgear, evo
  enyaq: row(10.8, 2.77, 1.58, 2100, [100, 8.5], 160, 37.5, 1, 'rwd', true),
  // circle: earlier check (about 9.8 m); the rest ~
  jimny: row(9.8, 2.25, 1.4, 1110, [100, 12], 145, 45, 0.85, 'rwd'),
  // mass: driveduel; circle (about 7 m), top ~, sprint to 50 ~, braking ~
  microlino: row(7, 1.57, 1.3, 600, [50, 5], 90, 45, 0.85, 'rwd', true),
  // circle: evspecifications.com; mass, sprint, top, braking ~
  smart: row(6.95, 1.87, 1.47, 1085, [100, 11.6], 130, 40, 0.95, 'rwd', true),
  // all ~
  gazelle: row(11, 2.9, 1.7, 2100, [100, 26], 130, 58, 0.75, 'rwd'),
  // mass: en.avtotachki.com (5500 kg); the rest ~
  bogdan: row(16, 3.86, 1.9, 5500, [60, 20], 90, 70, 0.6, 'rwd'),
  // circle: Tesla owner's manual; mass: kbb.com; sprint, top: kbb.com; braking ~
  cybertruck: row(13.3, 3.64, 1.72, 3000, [100, 4.3], 180, 42, 0.9, 'awd', true),
};

/** The sculpted cars without a licensed model, by body kind: all ~. */
export const KIND_SPECS: Readonly<Record<'sedan' | 'hatchback' | 'van', CarSpec>> = {
  sedan: row(10.6, 2.6, 1.5, 1300, [100, 11], 190, 40, 0.95, 'fwd'),
  hatchback: row(10.2, 2.5, 1.45, 1100, [100, 12], 180, 40, 0.95, 'fwd'),
  van: row(11.5, 3, 1.7, 2100, [100, 22], 140, 55, 0.75, 'rwd'),
};
