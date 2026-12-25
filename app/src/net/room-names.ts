// Names of rooms that are easy to say aloud: «Зелений бобер». The same words, written in Latin, are
// the address of the room, so a name typed by a friend finds it without a search.

/** Hard adjectives without their ending: -ий, -а, -е. */
const ADJECTIVES =
  'зелен червон жовт рожев бузков біл чорн золот срібн смугаст пухнаст кудлат хоробр швидк весел мудр хитр добр сонн голодн гучн тих спритн ласкав лінив чемн упевнен завзят моторн кмітлив космічн лісов річков польов зимов святков чарівн таємн вусат рудоволос'.split(
    ' ',
  );
type Gender = 'm' | 'f';
const ANIMALS: Readonly<Record<Gender, readonly string[]>> = {
  m: 'бобер лось їжак борсук вовк заєць кіт пес кабан зубр бик кінь баран цап козак хом’як тхір крук шпак дятел журавель лелека горобець півень гусак сом короп карась окунь рак жук джміль'.split(
    ' ',
  ),
  f: 'лисиця білка видра куниця миша корова коза вівця сова сорока ластівка синиця качка чапля зозуля щука жаба черепаха бджола ящірка рись пантера'.split(
    ' ',
  ),
};
const ENDING: Readonly<Record<Gender, string>> = { m: 'ий', f: 'а' };

const LATIN: Readonly<Record<string, string>> = Object.fromEntries(
  'а:a б:b в:v г:h ґ:g д:d е:e є:ie ж:zh з:z и:y і:i ї:i й:i к:k л:l м:m н:n о:o п:p р:r с:s т:t у:u ф:f х:kh ц:ts ч:ch ш:sh щ:shch ь: ю:iu я:ia'
    .split(' ')
    .map(pair => pair.split(':') as [string, string]),
);
const latin = (word: string): string => [...word].map(letter => LATIN[letter] ?? '').join('');

export interface RoomName {
  /** «Зелений бобер» */
  name: string;
  /** `zelenyi-bober` */
  slug: string;
}

function nameOf(adjective: string, animal: string, gender: Gender): RoomName {
  const word = adjective + ENDING[gender];
  const name = `${word} ${animal}`;
  return {
    name: name[0]!.toUpperCase() + name.slice(1),
    slug: `${latin(word)}-${latin(animal)}`,
  };
}

const animals = (['m', 'f'] as const).flatMap(gender =>
  ANIMALS[gender].map(animal => ({ animal, gender })),
);

export const ROOM_NAME_COUNT = ADJECTIVES.length * animals.length;

/** The name with this number, 0 … ROOM_NAME_COUNT − 1. */
export function roomName(index: number): RoomName {
  const { animal, gender } = animals[index % animals.length]!;
  return nameOf(ADJECTIVES[Math.floor(index / animals.length)]!, animal, gender);
}

let bySlug: Map<string, RoomName> | null = null;
export function findRoomName(slug: string): RoomName | null {
  bySlug ??= new Map(
    Array.from({ length: ROOM_NAME_COUNT }, (_, i) => roomName(i)).map(n => [n.slug, n]),
  );
  return bySlug.get(slug) ?? null;
}

/** What a friend typed, in Ukrainian or Latin letters, as a room; null when there is no such name. */
export function parseRoomName(text: string): RoomName | null {
  const words = text
    .toLowerCase()
    .replace(/[’'`ʼ"«»]/g, '')
    .trim()
    .split(/[\s-]+/);
  if (words.length !== 2) return null;
  const slug = words.map(word => (/^[a-z]+$/.test(word) ? word : latin(word))).join('-');
  return findRoomName(slug);
}
