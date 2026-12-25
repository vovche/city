// Eating what came out of the bag: the move of the body, with the camera turned to it, and the food
// in the hands for as long as it plays.
import { foodById, FOODS, type Food } from '../game/economy';
import { createFoodProps, type FoodProps } from '../render/food-props';
import type { Session } from './session';

/** The body may still be loading the clips; after this long the meal is over either way, s. */
const LONGEST_S = 7;
const SOONEST_END_S = 0.5;

export interface Meal {
  /** Starts eating; false when the body cannot right now. */
  start(food: Food): boolean;
  update(dt: number): void;
  /** What is eaten and for how long already, for the replay. */
  view(): { index: number; timeS: number } | null;
  dispose(): void;
}

export function createEating(s: Session): Meal {
  let food: Food | null = null;
  let age = 0;
  let props: FoodProps | null = null;

  const stop = (): void => {
    food = null;
    props?.hide();
  };

  return {
    start(next) {
      const body = s.playerCamera.body;
      if (food || body.placeIn(next.eating, 0) === null) {
        body.preload();
        return false;
      }
      if (!s.emotes?.play({ clip: next.eating, icon: next.icon, name: next.name })) return false;
      food = foodById(next.id)!;
      age = 0;
      return true;
    },
    update(dt) {
      if (!food) return;
      age += dt;
      const body = s.playerCamera.body;
      // Walking off, a fall or another move ends it.
      if (age > LONGEST_S || (age > SOONEST_END_S && body.acting() !== food.eating)) return stop();
      const at = body.at();
      props ??= createFoodProps(s.scene);
      props.show(food, body, at, at.yaw);
    },
    view: () => (food ? { index: FOODS.indexOf(food), timeS: age } : null),
    dispose() {
      props?.dispose();
    },
  };
}
