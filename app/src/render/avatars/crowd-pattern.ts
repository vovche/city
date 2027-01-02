/** What is printed or woven on a top; crowd-print.ts draws it by these numbers. */
export const PATTERN = {
  plain: 0,
  stripes: 1,
  plaid: 2,
  dots: 3,
  block: 4,
  emblem: 5,
  /** Vyshyvanka: an embroidered shirt front. */
  embroidery: 6,
  star: 7,
  heart: 8,
  bolt: 9,
  cat: 10,
  smile: 11,
  sixSeven: 12,
  field: 13,
  /** From 100: the number of a football shirt; from here on: of a hockey sweater, by the team. */
  hockeyHome: 200,
  hockeyAway: 300,
  /** The stripes of a hockey official. */
  official: 400,
} as const;
