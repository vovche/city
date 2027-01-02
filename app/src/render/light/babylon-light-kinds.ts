// What Babylon still draws on pages, told apart by the name of its material: how rough it is, what
// it mirrors, whether it glows by itself. Pure.

/** How the light plugin ends the shader of a material. */
export type LightKind =
  /** Not ours: another feature draws it or it has a light of its own. */
  | 'none'
  /** Matte or painted things. */
  | 'solid'
  /** Smoke, dust, tyre marks and chips: lit from everywhere, without a normal. */
  | 'dust'
  /** Lamps and markers: the colour is light. */
  | 'glow'
  /** Solid, and its emissive colour tells how much light it gets, or gives, by itself. */
  | 'lit';

export interface LightClass {
  readonly kind: LightKind;
  /** Percent, 0..100: they become whole numbers in a `#define`. */
  readonly rough: number;
  /** Mirrored share of the light that comes straight on, per mille. */
  readonly f0: number;
}

const solid = (rough: number, f0 = 40): LightClass => ({ kind: 'solid', rough, f0 });
const lit = (rough: number, f0 = 40): LightClass => ({ kind: 'lit', rough, f0 });
const NOT_OURS: LightClass = { kind: 'none', rough: 100, f0: 0 };

/** First match wins. */
const RULES: readonly (readonly [RegExp, LightClass])[] = [
  // The forest and the water have layers of their own; sky and horizon are light already.
  [/^(tree_|city-sky|horizon|water$|blueprint)/, NOT_OURS],
  [/^dynamic\/crossing-lamp|marker|beacon|^bus\/signs$/, { kind: 'glow', rough: 100, f0: 0 }],
  [/^army\/(amber|flash|beam)$/, { kind: 'glow', rough: 100, f0: 0 }],
  [/^(drift|crash)\/|^army\/burst$/, { kind: 'dust', rough: 100, f0: 0 }],
  [/^bus\/glass$/, solid(17, 89)],
  [/^bus\/solid$/, solid(35, 55)],
  [/^dynamic\/train/, solid(42)],
  [/^dynamic\/crossing/, solid(45)],
  [/^ped-crowd/, solid(82, 28)],
  // The stadium: painted signs, the rink under its own lamps.
  [/^rink\/ice$/, lit(20, 30)],
  [/^rink\/glass$/, lit(12, 60)],
  [/^(rink|stadium-sign)\//, lit(78)],
];
const ORDINARY = solid(80);

export function lightClassOf(material: string): LightClass {
  return RULES.find(([name]) => name.test(material))?.[1] ?? ORDINARY;
}
