// Which hair, hats and clothes are modelled for each kind of person.
import type { PeopleCategory } from '../../../src/render/avatars/people-variants';
import type { HairStyle } from './hair-pieces';
import type { Hat } from './hat-pieces';

export const HAIR_FOR: Record<PeopleCategory, readonly HairStyle[]> = {
  woman: ['bob', 'long', 'ponytail', 'bun', 'fringe'],
  man: ['short', 'quiff', 'curly', 'receding'],
  teenGirl: ['long', 'ponytail', 'fringe', 'bob'],
  teenBoy: ['short', 'quiff', 'curly'],
  girl: ['pigtails', 'ponytail', 'fringe', 'long'],
  boy: ['short', 'quiff', 'curly'],
  oldWoman: ['bun', 'bob', 'curly'],
  oldMan: ['receding', 'short'],
};

export const HATS_FOR: Record<PeopleCategory, readonly Hat[]> = {
  woman: ['straw', 'panama', 'wreath'],
  man: ['cap', 'panama'],
  teenGirl: ['wreath', 'cap'],
  teenBoy: ['cap'],
  girl: ['wreath', 'panama'],
  boy: ['cap', 'panama'],
  oldWoman: ['scarf', 'straw'],
  oldMan: ['flatcap', 'straw'],
};
