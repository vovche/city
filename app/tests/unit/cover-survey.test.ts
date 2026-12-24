import { expect, test } from 'bun:test';
import { GROUND_KIND } from '../../src/render/city/ground-kinds';
import {
  DISTANCE_STEP_M,
  EDGE_FROM_M,
  FENCE_BIT,
  HEIGHT_FROM_M,
  SURVEY_CELLS,
  surveyGround,
  type GroundSurvey,
  type SurveyPart,
} from '../../src/render/cover/ground-survey';

const BOUNDS = [-460, -460, 460, 460] as const;
type Corner = readonly [number, number, number];
const quad = (material: string, ...corners: [Corner, Corner, Corner, Corner]): SurveyPart => ({
  material,
  positions: Float32Array.from(corners.flat()),
  indices: [0, 1, 2, 0, 2, 3],
});
const flat = (material: string, x0: number, z0: number, x1: number, z1: number, y = 0) =>
  quad(material, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);

function at({ data }: GroundSurvey, x: number, z: number) {
  const word = data[Math.floor(z + 460) * SURVEY_CELLS + Math.floor(x + 460)]!;
  return {
    height: (word & 65535) / 100 + HEIGHT_FROM_M,
    kind: (word >> 16) & 15,
    fence: ((word >> 16) & FENCE_BIT) !== 0,
    edge: ((word >>> 24) & 15) * DISTANCE_STEP_M + EDGE_FROM_M,
    wall: (word >>> 28) * DISTANCE_STEP_M,
  };
}

test('the drawn height of a slope is kept to the centimetre', () => {
  const slope = quad(
    'green_grass',
    [-460, 0, -460],
    [460, 92, -460],
    [460, 92, 460],
    [-460, 0, 460],
  );
  const survey = surveyGround([slope], BOUNDS);
  for (const x of [-300, 0, 217]) expect(at(survey, x, 40).height).toBeCloseTo((x + 460.5) / 10, 1);
});

test('the edge of a road is known on both sides of it', () => {
  const survey = surveyGround(
    [flat('green_grass', -460, -460, 460, 460), flat('road_minor', -3, -460, 3, 460, 0.05)],
    BOUNDS,
  );
  expect(at(survey, 3.5, 0).edge).toBeCloseTo(0.5, 0);
  expect(at(survey, 5.5, 0).edge).toBeCloseTo(2.5, 0);
  expect(at(survey, 100, 0).edge).toBeGreaterThan(2.7);
  expect(at(survey, 2.5, 0).edge).toBeLessThan(0);
  // The rim of the road knows what grows beside it, its middle is a road.
  expect(at(survey, 2.5, 0).kind).toBe(GROUND_KIND.lawn);
  expect(at(survey, 0.5, 0).kind).toBe(GROUND_KIND.asphalt);
});

test('walls and fences are found, the inside of a house is bare', () => {
  const survey = surveyGround(
    [
      flat('green_grass', -460, -460, 460, 460),
      quad('wall_white', [0, 0, 0], [10, 0, 0], [10, 3, 0], [0, 3, 0]),
      flat('roof_red', -0.4, -0.4, 10.4, 8.4, 3),
      quad('fence_tex', [-40, 0, 20], [40, 0, 20], [40, 1.6, 20], [-40, 1.6, 20]),
      quad('wall_white', [60, 5, 0], [80, 5, 0], [80, 9, 0], [60, 9, 0]),
    ],
    BOUNDS,
  );
  expect(at(survey, 5.5, -0.5)).toMatchObject({ fence: false });
  expect(at(survey, 5.5, -0.5).wall).toBeLessThan(1);
  expect(at(survey, 5.5, -0.5).edge).toBeGreaterThan(0);
  expect(at(survey, 5.5, 4.5).edge).toBeLessThan(0);
  expect(at(survey, 20.5, 20.5)).toMatchObject({ fence: true });
  // A wall that hangs in the air has no foot.
  expect(at(survey, 70.5, 0.5).wall).toBeGreaterThan(3);
});

test('nothing grows under water', () => {
  const survey = surveyGround(
    [flat('green_grass', -460, -460, 460, 460), flat('water', 0, -20, 30, 20, 0.5)],
    BOUNDS,
  );
  expect(at(survey, 15.5, 0.5).edge).toBeLessThan(0);
});
