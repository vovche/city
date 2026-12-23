import { expect, mock, test } from 'bun:test';

for (const file of [
  'start/art.css',
  'start/start-screen.css',
  'ui/city-button.css',
  'ui/dashboard/dashboard.css',
])
  mock.module(`../../src/${file}`, () => ({}));
const { modeHref, nextIndex } = await import('../../src/start/start-screen');

test('a mode link keeps the query without the options the settings overrule', () => {
  expect(modeHref('drive', '')).toBe('/drive');
  expect(modeHref('fly', '?time=dusk&quality=low')).toBe('/fly?time=dusk&quality=low');
  expect(modeHref('fly', '?time=dusk&quality=low', ['quality'])).toBe('/fly?time=dusk');
  expect(modeHref('build', '?quality=low', ['quality', 'time'])).toBe('/build');
});

test('arrow keys wrap around the menu', () => {
  expect(nextIndex(0, 1, 4)).toBe(1);
  expect(nextIndex(3, 1, 4)).toBe(0);
  expect(nextIndex(0, -1, 4)).toBe(3);
  expect(nextIndex(-1, 1, 4)).toBe(0);
});
