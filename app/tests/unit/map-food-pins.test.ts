import { expect, test } from 'bun:test';
import { DEFAULT_CITY_MAP_BOUNDS } from '../../src/drive/city-places';
import { showFoodPins } from '../../src/ui/food-pin';

function visible(shortSidePx: number, zoom: number) {
  return showFoodPins(zoom, (shortSidePx * zoom) / DEFAULT_CITY_MAP_BOUNDS.size);
}

test('the town overview leaves room for labels on phones', () => {
  const town = 5.5;
  expect(visible(230, town)).toBe(false);
  expect(visible(230, town * 1.4 ** 2)).toBe(true);
  expect(visible(120, 28)).toBe(true);
});

test('the desktop town view still shows machines and the region stays clear', () => {
  expect(visible(633, 4)).toBe(true);
  expect(visible(633, 5.5)).toBe(true);
  expect(visible(2200, 1.02)).toBe(false);
});
