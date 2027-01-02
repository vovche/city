// The fighters of the arena: grown-ups of the town under ring names, dressed from the game's own
// wardrobe, each with a temper. Nobody here is a real person or somebody else's hero. Pure.
import { normalizeLook, type PlayerLook } from '../render/avatars/player-look';
import { TEMPERS, type Skill, type Temper } from './mind';

export interface Hero {
  id: string;
  name: string;
  /** One line about how they fight. */
  style: string;
  look: PlayerLook;
  /** What of the temper differs from the chosen difficulty. */
  temper: Partial<Temper>;
}

const look = (own: Partial<PlayerLook>): PlayerLook =>
  normalizeLook({ glasses: 'none', back: 'none', hat: 'none', ...own });

export const HEROES: readonly Hero[] = [
  {
    id: 'bairak',
    name: 'Байрак',
    style: 'Боксер. Серії рук і важкий аперкот',
    look: look({
      body: 'man',
      top: 'tee',
      bottom: 'trunks',
      shoes: 'boots',
      hair: 'crop',
      hairTone: 1,
      skin: 1,
      dyes: { top: '#8e1f24', bottom: '#8e1f24', shoes: '#1d1d22' },
      trims: { bottom: '#f0e9d8' },
    }),
    temper: { kicks: 0.2, bold: 0.75 },
  },
  {
    id: 'malva',
    name: 'Мальва',
    style: 'Швидкі ноги. Маваші та вертушка',
    look: look({
      body: 'woman',
      top: 'herosuit',
      bottom: 'leggings',
      shoes: 'none',
      hair: 'ponytail',
      hairTone: 5,
      dyes: { top: '#d5458f', bottom: '#2a2340' },
      trims: { bottom: '#d5458f' },
    }),
    temper: { kicks: 0.75 },
  },
  {
    id: 'kremin',
    name: 'Кремінь',
    style: 'Борець. Захвати й коліна',
    look: look({
      body: 'man',
      top: 'longsleeve',
      bottom: 'cargo',
      shoes: 'boots',
      hair: 'buzz',
      hairTone: 1,
      skin: 2,
      dyes: { top: '#3c4a3a', bottom: '#2c2d2b', shoes: '#4a3524' },
    }),
    temper: { holds: 0.34, bold: 0.6, kicks: 0.3 },
  },
  {
    id: 'vorskla',
    name: 'Ворскла',
    style: 'Терпляча. Блокує і карає за промах',
    look: look({
      body: 'woman',
      top: 'tee',
      outer: 'haori',
      bottom: 'sweatpants',
      shoes: 'sneakers',
      hair: 'bun',
      hairTone: 1,
      skin: 1,
      dyes: { top: '#f1efe6', outer: '#2f7fb5', bottom: '#1b2c44', shoes: '#f4f2ea' },
      trims: { bottom: '#8fd0ea' },
    }),
    temper: { bold: 0.35 },
  },
  {
    id: 'tsviakh',
    name: 'Цвях',
    style: 'Вуличний. Лоу-кіки та підсічки',
    look: look({
      body: 'man',
      top: 'tee',
      bottom: 'jeans',
      shoes: 'sneakers',
      hair: 'spiky',
      hairTone: 4,
      neck: 'chain',
      print: 3,
      dyes: { top: '#23252b', bottom: '#31465f', shoes: '#c7372f' },
    }),
    temper: { kicks: 0.6, bold: 0.65 },
  },
  {
    id: 'soika',
    name: 'Сойка',
    style: 'Універсалка. Довгі комбінації',
    look: look({
      body: 'woman',
      top: 'tee',
      bottom: 'shorts',
      shoes: 'boots',
      hair: 'bob',
      hairTone: 7,
      skin: 3,
      dyes: { top: '#f0b429', bottom: '#22303d', shoes: '#22303d' },
    }),
    temper: { chains: 0.9 },
  },
];

/** The player as they step into the ring: whatever hangs, falls off or breaks stays in the corner. */
export const strippedForRing = (own: PlayerLook): PlayerLook => ({
  ...own,
  back: 'none',
  bag: 'none',
  glasses: 'none',
  gloves: 'none',
  hat: 'none',
  neck: 'none',
});

export const temperOf = (hero: Hero, skill: Skill): Temper => ({
  ...TEMPERS[skill],
  ...hero.temper,
  // A bold or patient character still grows with the difficulty.
  ...(hero.temper.bold !== undefined && { bold: (hero.temper.bold + TEMPERS[skill].bold) / 2 }),
});
