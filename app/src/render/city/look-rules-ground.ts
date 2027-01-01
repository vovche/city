// Material names of everything that lies on the ground. First match wins.
import { GROUND_TONE } from './ground/tones';
import { LOOK_KIND, type RuleRow } from './look-kinds';

const { asphalt, cobbles, earth, gravel, lawn, mainRoad, marking, meadow, paving, soil, water } =
  LOOK_KIND;

export const GROUND_RULES: readonly RuleRow[] = [
  // The scan is the mud at its edge; the shader knows the colour of the water.
  [/^(water|region_water)/, 'soil_garden', [1, 1, 1], 0.06, water],
  [/^road_marking_raised$/, 'asphalt_main', GROUND_TONE.asphaltOld, 0.87, LOOK_KIND.raisedCrossing],
  [/road_marking/, 'asphalt_main', GROUND_TONE.asphaltMain, 0.86, marking],
  [/road_major/, 'asphalt_main', GROUND_TONE.asphaltMain, 0.86, mainRoad],
  [
    /road_minor|road_service|yard_asphalt|asphalt_plain/,
    'asphalt_main',
    GROUND_TONE.asphaltOld,
    0.88,
    asphalt,
  ],
  [/road_sett/, 'cobble_setts', GROUND_TONE.sett, 0.85, cobbles],
  [/road_concrete/, 'concrete_ground', GROUND_TONE.concrete, 0.88, asphalt],
  [/^kerb/, 'concrete_ground', GROUND_TONE.kerb, 0.8],
  [/sidewalk_pavers/, 'paving_pavers', GROUND_TONE.pavers, 0.85, paving],
  [/sidewalk/, 'paving_slabs', GROUND_TONE.slabs, 0.85, paving],
  [/house_path/, 'paving_slabs', GROUND_TONE.slabs, 0.85, paving],
  [/field_0/, 'dirt_path', GROUND_TONE.field, 0.95, soil],
  [/path_river|^path/, 'dirt_path', GROUND_TONE.earth, 0.95, earth],
  [/road_dirt|shoulder_dirt/, 'dirt_road', GROUND_TONE.track, 0.95, earth],
  [/road_gravel|rail_ballast|region_rail/, 'gravel', GROUND_TONE.gravel, 0.95, gravel],
  [/forest/, 'forest_floor', GROUND_TONE.forest, 0.95, soil],
  [/ground_sand/, 'sand', GROUND_TONE.sand, 0.95],
  // The mud of a bank comes from the distance to the water (water/shore-glsl.ts).
  [/wet_bank|meadow|wild|field|terrain/, 'grass_wild', GROUND_TONE.meadow, 0.95, meadow],
  [/^(ground_|green_|yard_)/, 'grass_lawn', GROUND_TONE.lawn, 0.95, lawn],
];
