// The picture stands on these numbers: real reflectances in the light of each hour must show the
// colours of the photographs of the town (sRGB 0..255).
import { describe, expect, test } from 'bun:test';
import {
  SKY_DAY,
  SKY_DUSK,
  SKY_NIGHT,
  ambientAt,
  groundLight,
  type Rgb,
  type SkyHour,
} from '../../src/render/light/sky-model';
import { displayed } from '../../src/render/light/tone';

const UP: Rgb = [0, 1, 0];
const GREY: Rgb = [0.18, 0.18, 0.18];
const PLASTER: Rgb = [0.7, 0.7, 0.7];
const ASPHALT: Rgb = [0.15, 0.15, 0.15];
const LAWN: Rgb = [0.05, 0.09, 0.02];

function shown(hour: SkyHour, albedo: Rgb, normal: Rgb, inSun: boolean): Rgb {
  const sky = ambientAt(groundLight(hour).ambient, normal);
  const facing = Math.max(
    0,
    normal.reduce((sum, n, i) => sum + n * hour.towards[i]!, 0),
  );
  return displayed(
    albedo.map((a, i) => a * (sky[i]! + (inSun ? facing * hour.sun[i]! : 0))) as unknown as Rgb,
  );
}
const luma = ([r, g, b]: Rgb): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
/** A wall that looks to the sun, and one that turns its back to it. */
const facingWall = ({ towards: [x, , z] }: SkyHour): Rgb => {
  const flat = Math.hypot(x, z);
  return [x / flat, 0, z / flat];
};
const backWall = (hour: SkyHour): Rgb => facingWall(hour).map(v => -v) as unknown as Rgb;

const report = (name: string, colour: Rgb): Rgb => {
  if (process.env.SHOW) console.log(name.padEnd(28), colour.map(v => Math.round(v)).join(','));
  return colour;
};

describe('day', () => {
  test('white plaster in the sun is bright and not clipped', () => {
    const white = report('day white sun', shown(SKY_DAY, PLASTER, facingWall(SKY_DAY), true));
    expect(luma(white)).toBeWithin(235, 248);
    expect(Math.max(...white)).toBeLessThan(250);
  });
  test('grey ground in the sun is a middle tone, a little warm', () => {
    const grey = report('day grey sun', shown(SKY_DAY, GREY, UP, true));
    expect(luma(grey)).toBeWithin(150, 170);
    expect(grey[0]).toBeGreaterThanOrEqual(grey[2]);
  });
  test('open shade stays readable and a little blue', () => {
    const grey = report('day grey shade', shown(SKY_DAY, GREY, UP, false));
    expect(luma(grey)).toBeWithin(92, 120);
    expect(grey[2] - grey[0]).toBeWithin(5, 40);
    report('day white shade', shown(SKY_DAY, PLASTER, backWall(SKY_DAY), false));
    report('day asphalt sun', shown(SKY_DAY, ASPHALT, UP, true));
    report('day asphalt shade', shown(SKY_DAY, ASPHALT, UP, false));
  });
  test('a lawn is a deep natural green', () => {
    const [r, g, b] = report('day lawn sun', shown(SKY_DAY, LAWN, UP, true));
    expect(luma([r, g, b])).toBeWithin(85, 120);
    expect(g / r).toBeWithin(1.1, 1.45);
    report('day lawn shade', shown(SKY_DAY, LAWN, UP, false));
  });
});

describe('dusk', () => {
  test('walls glow orange, the shade is blue and never black', () => {
    const wall = report('dusk white sun', shown(SKY_DUSK, PLASTER, facingWall(SKY_DUSK), true));
    expect(wall[0] - wall[2]).toBeGreaterThan(40);
    expect(luma(wall)).toBeWithin(190, 240);
    const shade = report('dusk white shade', shown(SKY_DUSK, PLASTER, backWall(SKY_DUSK), false));
    expect(shade[2]).toBeGreaterThan(shade[0]);
    expect(luma(report('dusk grey sun', shown(SKY_DUSK, GREY, UP, true)))).toBeWithin(75, 125);
    expect(luma(report('dusk grey shade', shown(SKY_DUSK, GREY, UP, false)))).toBeWithin(65, 105);
    report('dusk lawn', shown(SKY_DUSK, LAWN, UP, true));
  });
});

describe('night', () => {
  test('a road without a lamp can be read, the moon makes a difference', () => {
    const moon = report('night asphalt moon', shown(SKY_NIGHT, ASPHALT, UP, true));
    const shade = report('night asphalt shade', shown(SKY_NIGHT, ASPHALT, UP, false));
    expect(luma(shade)).toBeWithin(24, 60);
    expect(luma(moon)).toBeGreaterThan(luma(shade) + 6);
    report('night white moon', shown(SKY_NIGHT, PLASTER, facingWall(SKY_NIGHT), true));
    report('night lawn', shown(SKY_NIGHT, LAWN, UP, true));
  });
});
