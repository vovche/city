import { expect, test } from 'bun:test';
import { OKHTYRKA, TOWNS } from '../../src/app/town';
import {
  availableRoads,
  availableTowns,
  chosenTown,
  townHref,
  townSearch,
} from '../../src/app/town-choice';
import { inviteUrl } from '../../src/ui/friends/panel';

const kamianets = TOWNS.find(town => town.id === 'kamianets')!;
const all = ['okhtyrka', 'kamianets', 'poltava', 'sumy'];
const at = (search = '', hash = '') => ({ search, hash });

test('a town without its map is not offered, Okhtyrka always is', () => {
  expect(availableTowns([])).toEqual([OKHTYRKA]);
  expect(availableTowns(all)).toEqual(TOWNS);
  expect(availableRoads(OKHTYRKA, ['sumy']).map(road => road.name)).toEqual(['Суми']);
  expect(availableRoads(kamianets, all)).toEqual([]);
});

test('the address wins over the last town', () => {
  expect(chosenTown(at(), null, all)).toBe(OKHTYRKA);
  expect(chosenTown(at(), 'kamianets', all)).toBe(kamianets);
  expect(chosenTown(at('?city=kamianets'), 'okhtyrka', all)).toBe(kamianets);
  for (const old of ['classic', 'pages', 'okhtyrka'])
    expect(chosenTown(at(`?city=${old}`), 'kamianets', all)).toBe(OKHTYRKA);
});

test('a town that is gone or unknown falls back to Okhtyrka', () => {
  expect(chosenTown(at(), 'kamianets', ['okhtyrka'])).toBe(OKHTYRKA);
  expect(chosenTown(at('?city=kamianets'), null, ['okhtyrka'])).toBe(OKHTYRKA);
  expect(chosenTown(at(), 'atlantis', all)).toBe(OKHTYRKA);
});

test('the query of a town keeps the old values of city and the other options', () => {
  expect(townSearch('?quality=low', kamianets)).toBe('?quality=low&city=kamianets');
  expect(townSearch('?city=kamianets&quality=low', OKHTYRKA)).toBe('?quality=low');
  expect(townSearch('?city=classic', OKHTYRKA)).toBe('?city=classic');
  expect(townSearch('?city=classic', kamianets)).toBe('?city=kamianets');
});

test('a link to a town leaves the places of this one behind', () => {
  expect(townHref('/drive?at=1,2,3&time=night&route=sumy', kamianets)).toBe(
    '/drive?time=night&city=kamianets',
  );
  expect(townHref('?city=kamianets&freecam=1,2,3,4,5', OKHTYRKA, OKHTYRKA.roads![0])).toBe(
    '/drive?route=poltava',
  );
});

test('an invitation names the town; one without a town means Okhtyrka', () => {
  const room = { slug: 'zelenyi-bober', key: 'k'.repeat(16) };
  const invite = new URL(inviteUrl('https://city.test', kamianets, room));
  expect(invite.pathname + invite.search).toBe('/drive?city=kamianets');
  expect(chosenTown(invite, 'okhtyrka', all)).toBe(kamianets);
  const home = new URL(inviteUrl('https://city.test', OKHTYRKA, room));
  expect(home.href).toBe(`https://city.test/drive#room=${room.slug}.${room.key}`);
  expect(chosenTown(home, 'kamianets', all)).toBe(OKHTYRKA);
});
