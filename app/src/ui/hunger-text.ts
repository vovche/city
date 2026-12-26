// How hungry is too hungry, and what the warning says. Pure.
import { HUNGER } from '../game/economy';

export type HungerLevel = 'hungry' | 'critical';

export const hungerLevel = (stomach: number): HungerLevel | null =>
  stomach > HUNGER.low ? null : stomach > HUNGER.critical ? 'hungry' : 'critical';

export interface HungerState {
  stomach: number;
  /** Things to eat or drink in the bag. */
  items: number;
  money: number;
  /** The price of the cheapest food, ₴. */
  cheapest: number;
}

export interface HungerText {
  level: HungerLevel;
  title: string;
  advice: string;
}

export function hungerText(state: HungerState, touch: boolean): HungerText | null {
  const level = hungerLevel(state.stomach);
  if (!level) return null;
  const title =
    state.stomach <= 0
      ? 'Голод! Здоров’я тане'
      : level === 'critical'
        ? 'Ви вмираєте з голоду!'
        : 'Ви голодні';
  const advice = state.items
    ? `З’їжте щось із сумки — ${touch ? 'торкніться тут' : 'клавіша I'}`
    : state.money >= state.cheapest
      ? `Купіть їжу в автоматі 🍔${touch ? '' : ' (карта — M)'}`
      : 'Немає грошей: складіть тест з англійської в школі';
  return { level, title, advice };
}
