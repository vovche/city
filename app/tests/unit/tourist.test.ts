import { expect, test } from 'bun:test';
import { offerOrders, orderLength, takeOrder, tipNow, type Stop } from '../../src/game/orders';
import { PHRASES, SIGHTS, type SightId } from '../../src/game/riddles';
import {
  bonusFor,
  inEnglish,
  priceRiddle,
  sightStops,
  TOURISTS,
  touristOrder,
} from '../../src/game/tourist';
import { PEOPLE_VARIANTS } from '../../src/render/avatars/people-variants';
import { driverKey, riderId } from '../../src/render/pedestrian-guests';

const IDS = Object.keys(SIGHTS) as SightId[];
const stop = (x: number, name = `s${x}`): Stop => ({ name, x, z: 0, waitX: x, waitZ: 5 });
const stops = Array.from({ length: 40 }, (_, i) => stop(i * 100));
/** Every sight 40 m past a stop of the street, 300 m from the next one. */
const places = IDS.map((id, i) => ({
  name: SIGHTS[id].name ?? `Місце ${id}`,
  kind: SIGHTS[id].kind ?? 'sight',
  x: i * 300 + 40,
  z: 0,
}));
const seeded = (seed: number) => () => (seed = (seed * 16807 + 11) % 2147483647) / 2147483647;

test('the sights take the nearest stop and the name on the map, and a far one is left out', () => {
  const sights = sightStops(places, stops);
  expect([...sights.keys()]).toEqual(IDS);
  expect(sights.get('bus')).toMatchObject({ name: 'Місце bus', x: 300 });
  expect(sightStops([{ ...places[0]!, z: 500 }], stops).size).toBe(0);
});

test('a tourist goes to a sight within a ride, and the riddle offers it among two others', () => {
  const sights = sightStops(places, stops);
  const asked = new Set<string>();
  const random = seeded(7);
  for (let i = 0; i < 600; i++) {
    const order = touristOrder(stops, sights, stop(1500), random)!;
    expect(orderLength(order)).toBeWithin(700, 3001);
    expect(order.riddles).toHaveLength(2);
    const where = order.riddles![1]!;
    asked.add(where.say);
    expect(where.options[0]).toEqual({ text: order.to.name });
    expect(new Set(where.options.map(({ text }) => text)).size).toBe(3);
    const id = IDS.find(key => sights.get(key) === order.to)!;
    const { decoy } = SIGHTS[id].clues.find(({ say }) => say === where.say)!;
    expect(where.options[1]!.text).toBe(sights.get(decoy)!.name);
  }
  expect(asked.size).toBe(IDS.length * 2);
});

test('nobody asks for a place where there is nothing to show', () => {
  const few = sightStops(places.slice(0, 2), stops);
  expect(touristOrder(stops, few, stop(1500), Math.random)).toBeNull();
  const sights = sightStops(places, stops);
  expect(touristOrder(stops, sights, { x: 50_000, z: 0 }, Math.random)).toBeNull();
  // A map without the decoy still gives three choices.
  const three = sightStops(places.slice(0, 3), stops);
  const order = touristOrder(stops, three, stop(1500), Math.random)!;
  expect(order.riddles![1]!.options).toHaveLength(3);
});

test('every riddle has one right answer, a reply to each wrong one, and fits the window', () => {
  const riddles = [...Object.values(PHRASES).flat(), ...[38, 47, 71, 95].map(priceRiddle)];
  for (const { say, options, hint, why } of riddles) {
    expect(options).toHaveLength(3);
    expect(options.map(option => 'reply' in option)).toEqual([false, true, true]);
    for (const text of [say, hint, why]) expect(text.length).toBeWithin(5, 115);
    for (const { text } of options) expect(text.length).toBeWithin(5, 45);
  }
  for (const id of IDS)
    for (const { say, decoy, hint, why } of SIGHTS[id].clues) {
      expect(decoy).not.toBe(id);
      for (const text of [say, hint, why]) expect(text.length).toBeWithin(10, 100);
      // Any of the tourists may say it, a man or a woman.
      expect(why).not.toMatch(/(^| )(він|вона) (?!повільний)/i);
    }
  const english = [
    ...riddles.flatMap(({ say, options }) => [
      say,
      ...options.map(o => ('reply' in o ? o.reply : '')),
    ]),
    ...IDS.flatMap(id => [SIGHTS[id].no, ...SIGHTS[id].clues.map(({ say }) => say)]),
    ...TOURISTS.flatMap(({ hello, ouch, happy, sour }) => [hello, ouch, happy, sour]),
  ];
  for (const text of english) expect(text).not.toMatch(/[а-яіїєґ]/i);
});

test('the tourists are grown people whom nobody else in the taxi looks like', () => {
  for (const { look } of TOURISTS)
    expect(PEOPLE_VARIANTS[driverKey(riderId(...look)) >> 1]!.category).toBe(look[0]);
});

test('numbers are spelled right and every fare is asked among three different ones', () => {
  expect([0, 13, 20, 40, 41, 58, 99].map(inEnglish)).toEqual(
    ['zero', 'thirteen', 'twenty', 'forty', 'forty-one', 'fifty-eight', 'ninety-nine'], // prettier-ignore
  );
  expect(priceRiddle(47).options.map(({ text }) => text)).toEqual([
    'Forty-seven hryvnias.',
    'Fourteen hryvnias.',
    'Seventy-four hryvnias.',
  ]);
  for (let fare = 37; fare <= 95; fare++)
    expect(new Set(priceRiddle(fare).options.map(({ text }) => text)).size).toBe(3);
});

test('good English pays, less with a miss or a hint, and holes do not melt it', () => {
  expect([0, 1, 2].map(misses => bonusFor(misses, false))).toEqual([20, 10, 0]);
  expect([0, 1, 2].map(misses => bonusFor(misses, true))).toEqual([10, 5, 0]);
  const order = touristOrder(stops, sightStops(places, stops), stop(1500), Math.random)!;
  const trip = { ...takeOrder(order), stage: 'carry' as const, mood: 0, bonus: 60 };
  expect(tipNow(trip)).toBe(60);
  // The longest ride with every answer right stays below a good mark in the English test.
  expect(95 + 38 + 60).toBeLessThan(220);
  expect(offerOrders(stops, [], stop(1500), Math.random).every(o => !o.riddles)).toBe(true);
});
