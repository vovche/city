// Material names of the model kit, `<surface>__<rrggbb>`. Pure, shared by workers.
import type { PageLook } from '../page-format';

export const KIT_NAME = /^(.+)__([0-9a-f]{6})$/;
/** The colour of the scan itself: the look table knows it better than a material does. */
const SCAN = 'ffffff';

const hexByte = (linear: number): string => {
  const v = Math.min(1, Math.max(0, linear));
  const srgb = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(srgb * 255)
    .toString(16)
    .padStart(2, '0');
};

export const hexOf = (colour: PageLook['colour']): string =>
  colour.slice(0, 3).map(hexByte).join('');

/**
 * On bare brick, stone and slate the kit names a tint over the scan: `brick_red__f6eeee` is red
 * brick, almost untouched. The look table takes the colour of a name for the final one, and that is
 * what the base colour of the material holds: average of the scan times the tint.
 */
export function finalName({ name, colour }: Pick<PageLook, 'name' | 'colour'>): string {
  const [, surface, tint] = KIT_NAME.exec(name) ?? [];
  const final = hexOf(colour);
  return !surface || tint === SCAN || final === SCAN ? name : `${surface}__${final}`;
}
