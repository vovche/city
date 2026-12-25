// The police uniform of the game: navy blue with a bright yellow-green band and a cap. Made up: no
// real badges or insignia.
import { dress, type CrowdOutfit, type DressedAs } from './crowd-wardrobe';
import type { ShapePieces } from './crowd-format';
import { PATTERN } from './crowd-pattern';

const NAVY = 0x1d3a7a;
const DARK_NAVY = 0x172445;
const BOOTS = 0x16171c;
const BAND = 0xd9f23c;

const WHITE = 0xe9eef2;
const RED = 0xd6322a;

/** `medic`: the white and red of an ambulance instead of the police navy. */
export function uniform(person: DressedAs, shape: ShapePieces, medic = false): CrowdOutfit {
  const has = (part: string): boolean => part in shape.parts;
  const first = (...names: string[]): string => names.find(has) ?? names[0]!;
  // Dressed as usual by day without habits, then the clothes are changed.
  const usual = dress({ ...person, habit: 'plain', running: false }, shape);
  const covered = has('cap');
  const hair = Object.keys(shape.parts).find(
    name => name.endsWith('-hat') === covered && /^(sidepart|messy|bob|ponytail|bun)/.test(name),
  );
  const parts = ['head', first('shirt', 'longsleeve'), first('jeans', 'cargo'), 'loafers'];
  if (!has('loafers')) parts[3] = first('sneakers', 'flats');
  if (hair) parts.push(hair);
  if (covered) parts.push('cap');
  const palette = [...usual.palette];
  palette[1] = medic ? WHITE : NAVY;
  palette[2] = DARK_NAVY;
  palette[3] = BOOTS;
  palette[5] = medic ? WHITE : NAVY;
  palette[8] = medic ? WHITE : NAVY;
  const patternColor = medic ? RED : BAND;
  return { ...usual, parts, props: [], palette, pattern: PATTERN.block, patternColor };
}
