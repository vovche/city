// What traffic must know about single streets of Okhtyrka. `drive.json` keeps the OSM centre lines
// and way ids but no other tags, so the ways are listed here (map/inputs/osm.json).

/** Tags `oneway=yes` and `junction=roundabout`; every way is drawn in the direction of travel. */
export const ONE_WAY_IDS: ReadonlySet<string> = new Set([
  // Roundabout at the cathedral and its slip roads.
  'osm/81204105',
  'osm/81204106',
  'osm/81204108',
  'osm/81204109',
  'osm/81204110',
  // Roundabout in the centre and its slip roads.
  'osm/809933837',
  'osm/185421743',
  'osm/186759495',
  'osm/186759497',
  'osm/186759503',
  'osm/186759505',
  'osm/186759507',
  'osm/186759508',
  'osm/492193920',
  // Northern roundabout and its slip roads.
  'osm/777995966',
  'osm/365308253',
  'osm/365308254',
  'osm/777995962',
  'osm/777995963',
  'osm/777995964',
  'osm/777995965',
  // The two halves of the divided avenue, and two single streets.
  'osm/199417755',
  'osm/199417758',
  'osm/115523115',
  'osm/199423472',
]);

/** Main streets tagged `lanes=2` and driven both ways: the generator draws them 7 m wide. */
export const TWO_LANE_IDS: ReadonlySet<string> = new Set([
  'osm/72958303',
  'osm/81204107',
  'osm/218370320',
  'osm/225726281',
  'osm/84424857',
  'osm/269388967',
]);
