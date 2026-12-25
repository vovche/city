// Which bodies are taken from the `humans` repository, how their faces and builds are set, and what
// each of them can wear. The names of the parts are what the game asks for: see crowd-wardrobe.ts and
// player-wardrobe.ts.
import { PEOPLE_SHAPES, type PeopleShape } from '../../../src/render/avatars/people-variants';
import { PLAYER_BODIES, type PlayerBody } from '../../../src/render/avatars/player-wardrobe';

/** Slot to item, as export.py reads it. */
type Wear = Record<string, string | boolean>;
export interface ShapeRequest {
  key: string;
  character: 'man' | 'woman' | 'girl' | 'boy';
  heightM: number;
  sliders: Record<string, number>;
  face: { brows?: string; beard?: string; beardAmount?: number; bald?: boolean };
  detail: 'crowd' | 'player';
  parts: { name: string; wear: Wear }[];
}

const part = (name: string, wear: Wear): ShapeRequest['parts'][number] => ({ name, wear });
const HEAD = part('head', { head: true });
const tops = (...items: string[]) => items.map(top => part(top, { top }));
const jacket = part('jacket', { top: 'tee', outer: 'jacket' });
const bottoms = (...items: string[]) => items.map(bottom => part(bottom, { bottom }));
const shoes = (...items: string[]) =>
  items.map(item => part(item === 'shoes' ? 'loafers' : item, { shoes: item }));
const hairs = (...items: string[]) => items.map(hair => part(hair, { hair }));
/** The same hair pressed down, to go under hats. */
const underHat = (...items: string[]) =>
  items.map(hair => part(`${hair}-hat`, { hair, hat: true }));
const hats = (...items: string[]) => items.map(hat => part(hat, { hat }));
const glasses = (item = 'round') => part('glasses', { glasses: item });
const backpack = part('backpack', { back: 'backpack' });
const neck = part('neckscarf', { neck: 'scarf' });

/** Nobody in the town frowns. */
const FRIENDLY = { smile: 0.85, browAngle: 0.45, browHeight: 0.4 };

const CROWD: Record<PeopleShape, Omit<ShapeRequest, 'key' | 'heightM' | 'detail'>> = {
  womanSlim: {
    character: 'woman',
    sliders: { ...FRIENDLY, eyeSize: 0.55, cheekbones: 0.3 },
    face: { brows: 'natural' },
    parts: [
      HEAD,
      ...tops('tee', 'shirt', 'longsleeve'),
      jacket,
      ...bottoms('jeans', 'skirt', 'leggings'),
      ...shoes('sneakers', 'flats'),
      ...hairs('bob', 'long', 'ponytail', 'bun'),
      ...underHat('long'),
      ...hats('sunhat', 'cap'),
      glasses(),
      backpack,
      neck,
    ],
  },
  womanFull: {
    character: 'woman',
    sliders: { ...FRIENDLY, weight: 0.42, faceRound: 0.4, cheeks: 0.3, eyeSize: 0.25 },
    face: { brows: 'arched' },
    parts: [
      HEAD,
      ...tops('tee', 'shirt', 'oversize'),
      jacket,
      ...bottoms('jeans', 'skirt', 'baggy'),
      ...shoes('sneakers', 'flats'),
      ...hairs('wavy', 'bob', 'bun', 'crop'),
      ...underHat('bob'),
      ...hats('sunhat', 'bucket'),
      glasses('square'),
      backpack,
      neck,
    ],
  },
  manSlim: {
    character: 'man',
    sliders: { ...FRIENDLY, muscle: 0.1, eyeSize: 0.3 },
    face: { brows: 'thick', beard: 'stubble', beardAmount: 0.3 },
    parts: [
      HEAD,
      ...tops('tee', 'shirt', 'hoodie'),
      jacket,
      ...bottoms('jeans', 'cargo', 'shorts'),
      ...shoes('sneakers', 'shoes'),
      ...hairs('sidepart', 'messy', 'curly'),
      ...underHat('sidepart'),
      ...hats('cap', 'beanie'),
      glasses('square'),
      backpack,
    ],
  },
  manFull: {
    character: 'man',
    sliders: { ...FRIENDLY, weight: 0.45, faceRound: 0.35, jawWidth: 0.2, age: 0.25 },
    face: { brows: 'thick', beard: 'beard', beardAmount: 0.75 },
    parts: [
      HEAD,
      ...tops('tee', 'shirt', 'longsleeve'),
      jacket,
      ...bottoms('jeans', 'sweatpants', 'shorts'),
      ...shoes('sneakers', 'shoes'),
      ...hairs('crop', 'sidepart', 'messy'),
      ...underHat('crop'),
      ...hats('cap', 'bucket'),
      glasses(),
      backpack,
    ],
  },
  teenGirl: {
    character: 'woman',
    sliders: { ...FRIENDLY, weight: -0.2, faceRound: 0.35, eyeSize: 0.7, chinLength: -0.25 },
    face: { brows: 'natural' },
    parts: [
      HEAD,
      ...tops('tee', 'hoodie', 'oversize'),
      jacket,
      ...bottoms('jeans', 'skirt', 'baggy'),
      ...shoes('sneakers'),
      ...hairs('long', 'ponytail', 'wavy', 'pigtails'),
      ...underHat('long'),
      ...hats('cap', 'beanie', 'headphones'),
      glasses(),
      backpack,
    ],
  },
  teenBoy: {
    character: 'man',
    sliders: {
      ...FRIENDLY,
      weight: -0.35,
      muscle: -0.3,
      faceRound: 0.4,
      jawWidth: -0.3,
      chinLength: -0.3,
      eyeSize: 0.75,
      neckWidth: -0.35,
    },
    face: { brows: 'natural' },
    parts: [
      HEAD,
      ...tops('tee', 'hoodie', 'oversize'),
      jacket,
      ...bottoms('jeans', 'baggy', 'shorts'),
      ...shoes('sneakers'),
      ...hairs('messy', 'curly', 'spiky', 'crop'),
      ...underHat('messy'),
      ...hats('cap', 'beanie', 'headphones'),
      glasses(),
      backpack,
    ],
  },
  girl: {
    character: 'girl',
    sliders: { ...FRIENDLY, eyeSize: 0.55 },
    face: { brows: 'natural' },
    parts: [
      HEAD,
      ...tops('tee', 'longsleeve', 'hoodie'),
      ...bottoms('jeans', 'skirt', 'leggings'),
      ...shoes('sneakers'),
      ...hairs('pigtails', 'ponytail', 'long', 'bob'),
      ...underHat('long'),
      ...hats('bucket', 'catears'),
      backpack,
    ],
  },
  boy: {
    character: 'boy',
    sliders: { ...FRIENDLY, eyeSize: 0.6 },
    face: { brows: 'natural' },
    parts: [
      HEAD,
      ...tops('tee', 'longsleeve', 'hoodie'),
      ...bottoms('jeans', 'shorts', 'sweatpants'),
      ...shoes('sneakers'),
      ...hairs('sidepart', 'messy', 'curly', 'crop'),
      ...underHat('messy'),
      ...hats('cap', 'bucket'),
      backpack,
    ],
  },
  oldWoman: {
    character: 'woman',
    sliders: { ...FRIENDLY, weight: 0.5, faceRound: 0.4, cheeks: 0.4, mouthWidth: 0.1 },
    face: { brows: 'thin' },
    parts: [
      HEAD,
      ...tops('shirt', 'longsleeve'),
      jacket,
      ...bottoms('skirt', 'baggy'),
      ...shoes('flats', 'sneakers'),
      ...hairs('bun', 'bob', 'curly'),
      ...underHat('bob'),
      ...hats('sunhat'),
      glasses(),
      neck,
    ],
  },
  oldMan: {
    character: 'man',
    sliders: { ...FRIENDLY, weight: 0.3, age: 0.9, muscle: -0.4, earSize: 0.3 },
    face: { brows: 'thick', beard: 'moustache', beardAmount: 0.95 },
    parts: [
      HEAD,
      ...tops('shirt', 'longsleeve'),
      jacket,
      ...bottoms('jeans', 'baggy'),
      ...shoes('shoes', 'sneakers'),
      ...hairs('crop', 'sidepart'),
      ...underHat('crop'),
      ...hats('sunhat'),
      glasses('square'),
    ],
  },
};

const PLAYER_WARDROBE = (body: PlayerBody): ShapeRequest['parts'] => {
  const { tops: top, bottoms: bottom, shoes: shoe, hairs: hair, hats: hat } = PLAYER_BODIES[body];
  const real = (items: readonly string[]) => items.filter(item => item !== 'none');
  const plain = real(top).filter(item => item !== 'jacket');
  return [
    HEAD,
    ...tops(...plain),
    ...(top.includes('jacket') ? [jacket] : []),
    ...bottoms(...bottom),
    ...shoe.map(item => part(item, { shoes: item === 'loafers' ? 'shoes' : item })),
    ...hairs(...real(hair)),
    ...underHat(...real(hair)),
    ...hats(...real(hat)),
    ...['round', 'square', 'aviator'].map(item => part(`glasses-${item}`, { glasses: item })),
    ...['backpack', 'catpack', 'cape', 'wings'].map(back => part(back, { back })),
  ];
};
const PLAYER: Record<PlayerBody, Pick<ShapeRequest, 'character' | 'sliders' | 'face'>> = {
  youth: CROWD.teenBoy,
  girl13: CROWD.teenGirl,
  boy: CROWD.boy,
  girl: CROWD.girl,
};

export const CROWD_SHAPES: ShapeRequest[] = (Object.keys(CROWD) as PeopleShape[]).map(key => ({
  key,
  heightM: PEOPLE_SHAPES[key],
  detail: 'crowd',
  ...CROWD[key],
}));
export const PLAYER_SHAPES: ShapeRequest[] = (Object.keys(PLAYER) as PlayerBody[]).map(body => ({
  key: `player-${body}`,
  heightM: PLAYER_BODIES[body].heightM,
  detail: 'player',
  character: PLAYER[body].character,
  sliders: PLAYER[body].sliders,
  face: PLAYER[body].face,
  parts: PLAYER_WARDROBE(body),
}));
