import { afterEach, expect, test } from 'bun:test';
import { createSurfaceIndex } from '../../src/drive/surface-index';
import { tractionFor } from '../../src/drive/traction';
import { footGrip, iceAt, setIceWater } from '../../src/season/ice';
import { applySeason, seasonNow } from '../../src/season/state';

afterEach(() => {
  Object.assign(seasonNow, { choice: 'auto', winter: false });
  setIceWater(() => null);
});

test('the season follows the calendar, ?date= and the choice of the player', () => {
  applySeason(null, false, new Date(2026, 11, 26));
  expect(seasonNow.winter).toBe(true);
  applySeason('07-01', false, new Date(2026, 11, 26));
  expect(seasonNow.winter).toBe(false);
  // Automated browsers keep summer unless they ask.
  applySeason(null, true, new Date(2026, 11, 26));
  expect(seasonNow.winter).toBe(false);
  seasonNow.choice = 'winter';
  applySeason('07-01', true);
  expect(seasonNow.winter).toBe(true);
});

test('water and roads are ice only in winter', () => {
  setIceWater(() => 100);
  expect(iceAt(0, 0)).toBeNull();
  expect(footGrip(0, 0)).toBeNull();
  seasonNow.winter = true;
  expect(iceAt(0, 0)).toBe(100);
  expect(footGrip(0, 0)).toBeLessThan(2);
});

test('winter takes grip and braking', () => {
  const dry = tractionFor('asphalt', 0);
  const snow = tractionFor('asphalt', 0, false, 'snow');
  const ice = tractionFor('asphalt', 0, false, 'ice');
  expect(dry.grip).toBe(1);
  expect(snow.brake).toBeLessThan(dry.brake);
  expect(ice.grip).toBeLessThan(snow.grip);
});

test('winter raises the riverbed to ice level but leaves higher crossings alone', () => {
  const ground = createSurfaceIndex();
  ground.setOverlay(x => (x === 0 ? 97 : 103));
  setIceWater(() => 100);
  expect(ground.heightAt(0, 0)).toBe(97);
  applySeason('12-26', true);
  expect(ground.heightAt(0, 0)).toBe(100);
  expect(ground.heightAt(1, 0)).toBe(103);
  applySeason('07-01', true);
  expect(ground.heightAt(0, 0)).toBe(97);
});
