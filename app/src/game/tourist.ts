// The English-speaking tourist: a ride whose end the driver has to understand. Pure; the texts are
// in game/riddles.ts, the ride itself is an order like any other (game/orders.ts).
import type { Client } from './order-clients';
import { endsFrom, makeOrder, startsNear, type Order, type Stop } from './orders';
import { PHRASES, SIGHTS, type Riddle, type SightId } from './riddles';

export interface Tourist extends Client {
  phrases: readonly Riddle[];
}

export const TOURISTS: readonly Tourist[] = [
  {
    name: 'Турист Олівер',
    look: ['man', 2],
    phrases: PHRASES.oliver,
    hello: 'Perfect! Let’s go!',
    ouch: 'Oh! Is this a road or the Moon?',
    happy: 'Brilliant! The best taxi in the world!',
    sour: 'Thank you. My suitcase feels sick.',
  },
  {
    name: 'Туристка Емма',
    look: ['woman', 4],
    phrases: PHRASES.emma,
    hello: 'Great! I love this town already!',
    ouch: 'Wow! Do it again! No, please don’t.',
    happy: 'That was fun! Thank you!',
    sour: 'I need a new backpack. And a new back.',
  },
  {
    name: 'Містер Вільям',
    look: ['oldMan', 2],
    phrases: PHRASES.william,
    hello: 'Splendid! Drive on, my friend.',
    ouch: 'My hat! Never mind, I found it.',
    happy: 'Smooth as butter! Thank you.',
    sour: 'I’ll walk back, thank you.',
  },
  {
    name: 'Місис Марґарет',
    look: ['oldWoman', 3],
    phrases: PHRASES.margaret,
    hello: 'Lovely! Off we go, dear.',
    ouch: 'Oh dear! My teeth are still here.',
    happy: 'What a good driver! Thank you, dear.',
    sour: 'I was knitting a scarf. Now it’s a knot.',
  },
  {
    name: 'Турист Джек',
    look: ['man', 6],
    phrases: PHRASES.jack,
    hello: 'Awesome! Let’s roll!',
    ouch: 'Oops! Another photo of my own knee.',
    happy: 'Awesome ride! I got great photos!',
    sour: 'All my photos are shaky. So am I.',
  },
];

/** ₴ for an answer right at once, at the second try and at the last one; a hint costs half. */
const BONUS = [20, 10, 0] as const;
export const bonusFor = (misses: number, hinted: boolean): number =>
  (BONUS[misses] ?? 0) / (hinted ? 2 : 1);

/** A stop this near a sight serves it, m. */
const SIGHT_STOP_M = 130;

export interface MapPlace {
  name: string;
  kind: string;
  x: number;
  z: number;
}
type Sights = ReadonlyMap<SightId, Stop>;

/** The sights of this map with the nearest stop of each, called by the name on the map. */
export function sightStops(places: readonly MapPlace[], stops: readonly Stop[]): Sights {
  const found = new Map<SightId, Stop>();
  for (const id of Object.keys(SIGHTS) as SightId[]) {
    const { kind, name } = SIGHTS[id];
    const place = places.find(p => (name ? p.name.startsWith(name) : p.kind === kind));
    if (!place) continue;
    const far = (stop: Stop): number => Math.hypot(stop.x - place.x, stop.z - place.z);
    const near = stops.reduce<Stop | null>((a, b) => (a && far(a) <= far(b) ? a : b), null);
    if (near && far(near) <= SIGHT_STOP_M) found.set(id, { ...near, name: place.name });
  }
  return found;
}

const pick = <T>(list: readonly T[], random: () => number): T | undefined =>
  list[Math.floor(random() * list.length)];

/** Where to, as a riddle: the right sight, the one the words seem to name and one more. */
function whereRiddle(id: SightId, sights: Sights, random: () => number): Riddle {
  const { say, decoy, hint, why } = pick(SIGHTS[id].clues, random)!;
  const others = [...sights.keys()].filter(other => other !== id && other !== decoy);
  const wrong = sights.has(decoy) ? [decoy] : [];
  while (wrong.length < 2) wrong.push(others.splice(Math.floor(random() * others.length), 1)[0]!);
  const options = [
    { text: sights.get(id)!.name },
    ...wrong.map(other => ({ text: sights.get(other)!.name, reply: SIGHTS[other].no })),
  ];
  return { say, ask: 'Куди їдемо?', options, hint, why };
}

/** A tourist near a car at `at`; null where there is nothing to show. */
export function touristOrder(
  stops: readonly Stop[],
  sights: Sights,
  at: { x: number; z: number },
  random: () => number,
): Order | null {
  if (sights.size < 3) return null;
  const near = startsNear(stops, at);
  while (near.length) {
    const from = near.splice(Math.floor(random() * near.length), 1)[0]!;
    const to = pick(endsFrom([...sights.values()], from), random);
    if (!to) continue;
    const id = [...sights].find(([, stop]) => stop === to)![0];
    const tourist = pick(TOURISTS, random)!;
    const riddles = [pick(tourist.phrases, random)!, whereRiddle(id, sights, random)];
    return { ...makeOrder('tourist', tourist, from, to), riddles };
  }
  return null;
}

const ONES =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');

/** 0…99 in English. */
export function inEnglish(n: number): string {
  if (n < 20) return ONES[n]!;
  const tens = TENS[Math.floor(n / 10) - 2]!;
  return n % 10 ? `${tens}-${ONES[n % 10]}` : tens;
}

/** «How much is it?»: the fare among the numbers it is mixed up with. */
export function priceRiddle(fare: number): Riddle {
  const tens = Math.floor(fare / 10);
  const swapped = (fare % 10) * 10 + tens;
  const alike = [10 + tens, swapped, fare + 10, fare - 10];
  const wrong = [...new Set(alike)].filter(n => n !== fare && n > 12 && n < 100).slice(0, 2);
  const words = (n: number): string => {
    const text = inEnglish(n);
    return `${text[0]!.toUpperCase()}${text.slice(1)} hryvnias.`;
  };
  return {
    say: 'Here we are! How much is it, please?',
    ask: `На лічильнику ${fare} ₴. Що відповіси?`,
    options: [
      { text: words(fare) },
      ...wrong.map(n => ({
        text: words(n),
        reply:
          n > fare
            ? `${n}? Did we go to London and back?`
            : `Only ${n}? You’re very kind, but look at the meter.`,
      })),
    ],
    hint: '-teen — це від 13 до 19, а -ty — десятки. Спершу десятки, потім одиниці.',
    why: `${fare} — ${inEnglish(fare)}. Кінець -teen мають числа 13–19, а кінець -ty — десятки.`,
  };
}
