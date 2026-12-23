import { expect, mock, test } from 'bun:test';

for (const file of ['art.css', 'start-screen.css'])
  mock.module(`../../src/start/${file}`, () => ({}));
const { modeHref, nextIndex } = await import('../../src/start/start-screen');

test('a mode link keeps the query and carries the chosen quality', () => {
  expect(modeHref('drive', '', '')).toBe('/drive');
  expect(modeHref('fly', '?time=dusk', 'high')).toBe('/fly?time=dusk&quality=high');
  expect(modeHref('build', '?quality=low', '')).toBe('/build');
});

test('arrow keys wrap around the menu', () => {
  expect(nextIndex(0, 1, 4)).toBe(1);
  expect(nextIndex(3, 1, 4)).toBe(0);
  expect(nextIndex(0, -1, 4)).toBe(3);
  expect(nextIndex(-1, 1, 4)).toBe(0);
});
