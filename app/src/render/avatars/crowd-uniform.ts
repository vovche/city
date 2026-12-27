// Service uniforms are authored outfits; civilian colour and clothing choices stay independent.
import { dress, type CrowdOutfit, type DressedAs } from './crowd-wardrobe';
import type { ShapePieces } from './crowd-format';
import { PATTERN } from './crowd-pattern';
import { FIELD_COLORS, POLICE_COLORS, POLICE_PARTS } from './police-wardrobe';

const WHITE = 0xe9eef2;
const RED = 0xd6322a;

export function uniform(
  person: DressedAs,
  shape: ShapePieces,
  medic = false,
  field: boolean | 'soldier' = false,
): CrowdOutfit {
  const has = (part: string): boolean => part in shape.parts;
  const first = (...names: string[]): string => names.find(has) ?? names[0]!;
  const usual = dress({ ...person, habit: 'plain', running: false }, shape);
  const hat = !medic && has(POLICE_PARTS.hat) ? POLICE_PARTS.hat : 'cap';
  const covered = has(hat);
  const chosenHair = Object.keys(shape.parts).find(
    name =>
      name.endsWith('-hat') === covered &&
      /^(sidepart|crop|long|messy|bob|ponytail|bun)/.test(name),
  );
  const colors =
    field === 'soldier'
      ? { shirt: 0x7d8260, navy: 0x454e38, boots: 0x423629 }
      : field
        ? FIELD_COLORS
        : POLICE_COLORS;
  const palette = [...usual.palette];
  palette[1] = medic ? WHITE : colors.shirt;
  palette[2] = colors.navy;
  palette[3] = colors.boots;
  palette[5] = medic ? WHITE : colors.navy;
  palette[8] = medic ? WHITE : colors.navy;
  palette[11] = colors.navy;
  const parts = [
    'head',
    medic ? first('shirt', 'longsleeve') : first(POLICE_PARTS.top, 'shirt', 'longsleeve'),
    medic ? first('jeans', 'cargo') : first(POLICE_PARTS.bottom, 'cargo', 'jeans'),
    medic
      ? first('loafers', 'sneakers', 'flats')
      : first(POLICE_PARTS.shoes, 'loafers', 'sneakers', 'flats'),
  ];
  const hair = !medic && has(POLICE_PARTS.hair) ? POLICE_PARTS.hair : chosenHair;
  if (hair) parts.push(hair);
  if (covered) parts.push(hat);
  return {
    ...usual,
    parts,
    props: [],
    palette,
    pattern: medic ? PATTERN.block : field ? PATTERN.field : PATTERN.plain,
    patternColor: field ? 0x4c5138 : RED,
  };
}
