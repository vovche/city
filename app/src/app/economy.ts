// Money and hunger in the running game: saved in this browser, shown on the HUD, spent at the
// vending machines and on rentals, and eaten out of the bag.
import {
  buy,
  healing,
  stock,
  type Shop,
  eat,
  foodById,
  FOODS,
  HUNGER,
  parseEconomy,
  passTime,
  pay,
  RENTAL,
  rideMinutes,
  type Food,
} from '../game/economy';
import { payTest, shareToday } from '../game/quiz';
import type { RideKind } from '../drive/ride-spots';
import { createBagPanel, createShopPanel } from '../ui/food-panels';
import { createEconomyHud } from '../ui/economy-hud';
import { createHungerAlert } from '../ui/hunger-alert';
import { hungerText } from '../ui/hunger-text';
import { isTextField } from '../ui/escape';
import { createEating, mealMode, type Meal } from './eating';
import type { Session } from './session';
import { wayArrow } from '../ui/way-arrow';
import { nearest } from '../ui/compass-math';
import { MACHINES } from './vending';

const KEY = 'bell.economy';
const EARN = 'Заробити: тест з англійської в школі у Високому (карта — M)';
/** The local date: tests pay less when repeated within it. */
const today = (): string => new Date().toDateString();
const SAVE_EVERY_S = 5;
/** A longer frame counts as this much play, s. */
const LONGEST_FRAME_S = 0.25;

export interface Economy {
  /** Once a frame of the game being played. */
  update(dt: number): void;
  openShop(kind?: Shop): void;
  toggleBag(): void;
  /** Takes the unlock fee; false, with a hint, when the money does not reach. */
  rent(kind: RideKind): boolean;
  /** Pays a ticket; false when the money does not reach. */
  ticket(fare: number): boolean;
  /** A line on the money panel. */
  say(text: string): void;
  /** Fees of a ride that lasts `rideS` seconds by now. */
  charge(kind: RideKind, rideS: number): void;
  /** After WASTED there is something in the stomach again. */
  revive(): void;
  money(): number;
  /** 0 = starving; for the warning and the direction markers. */
  stomach(): number;
  /** Pays the player, such as for a quest of the calendar. */
  earn(sum: number): void;
  fine(sum: number): void;
  /** What a test topic pays today, share of the full pay. */
  testShare(topic: string): number;
  /** Pays for a marked test; returns the ₴. */
  payTest(topic: string, mark: number): number;
  eating: Meal;
  /** A meal that is given, such as in the police cell. */
  feed(food: number): void;
}

export function createEconomy(s: Session, storage: Storage | null): Economy {
  const state = parseEconomy(storage?.getItem(KEY) ?? null);
  const save = (): void => {
    try {
      storage?.setItem(KEY, JSON.stringify(state));
    } catch {
      // Storage is full or forbidden: this visit still counts.
    }
  };
  const hud = createEconomyHud(() => toggleBag());
  const alert = createHungerAlert(() => toggleBag());
  const cheapest = Math.min(...FOODS.map(food => food.price));
  const eating = createEating(s);
  let minutes = 0;
  let unsaved = 0;
  let warned = state.stomach <= HUNGER.low;

  const redraw = (): void => {
    hud.setHunger(s.hungerOn);
    hud.show(state.money, state.stomach / HUNGER.max, state.bag.length);
  };
  const changed = (): void => {
    save();
    redraw();
  };

  let kind: Shop = 'machine';
  const shop = createShopPanel({
    kind: () => kind,
    onBuy(id) {
      const food = stock(kind).find(item => item.id === id);
      if (!food) return;
      const result = buy(state, food);
      if (result === 'money') hud.say(`Не вистачає грошей. ${EARN}`);
      else if (result === 'full') hud.say('У сумці немає місця');
      else hud.say(`${food.name} — у сумці`);
      changed();
      shop.show(state);
    },
    onOpen: () => s.setKeyboardOwner('shop', true),
    onClose: () => s.setKeyboardOwner('shop', false),
  });

  const consume = (slot: number): void => {
    const food: Food | undefined = foodById(state.bag[slot] ?? '');
    if (!food) return;
    const mode = mealMode(s);
    if (mode === 'police') {
      hud.say('У поліцейській машині їсти не можна');
      return;
    }
    if (!mode) {
      hud.say('Їсти можна пішки або пасажиром');
      return;
    }
    bag.close();
    // Passenger poses belong to the vehicle. Standing emotes would turn the
    // camera and override the passenger's pose while the ride is moving.
    if (mode === 'standing' && !eating.start(food)) {
      hud.say('Зараз не вийде — спробуйте за мить');
      return;
    }
    if (eat(state, slot)) {
      s.vitals?.heal(healing(food));
      if (mode === 'passenger')
        hud.say(`${food.eating === 'drink' ? 'Випито' : 'З’їдено'} · ${food.name}`);
    }
    warned = state.stomach <= HUNGER.low;
    changed();
  };
  const bag = createBagPanel({
    onEat: consume,
    onOpen: () => s.setKeyboardOwner('bag', true),
    onClose: () => s.setKeyboardOwner('bag', false),
  });

  const toggleBag = (): void => {
    if (bag.isOpen) bag.close();
    else if (s.walk && !s.editor && !s.keyboardOwned()) {
      s.playerCamera.body.preload();
      bag.open();
      bag.show(state);
    }
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'KeyI' || event.repeat || isTextField(event.target)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    toggleBag();
  };
  addEventListener('keydown', onKeyDown);
  addEventListener('pagehide', save);
  s.onDispose(() => {
    save();
    removeEventListener('keydown', onKeyDown);
    removeEventListener('pagehide', save);
    shop.dispose();
    bag.dispose();
    eating.dispose();
    hud.dispose();
    alert.dispose();
  });
  redraw();

  /** The warning of hunger, with the way to the nearest food machine. */
  const warn = (): void => {
    const playing = s.hungerOn && s.walk && !s.editor && !s.law?.inCell();
    const text = playing
      ? hungerText(
          { stomach: state.stomach, items: state.bag.length, money: state.money, cheapest },
          s.touchControls.visible,
        )
      : null;
    const camera = s.scene.activeCamera;
    let way = '';
    if (text && camera) {
      const eye = camera.globalPosition;
      const machine = nearest(MACHINES, eye)!;
      way = wayArrow(eye, camera.getForwardRay().direction, machine);
    }
    alert.show(text, way, state.bag.length > 0);
  };

  return {
    eating,
    feed(food) {
      state.stomach = Math.min(HUNGER.max, state.stomach + food);
      warned = state.stomach <= HUNGER.low;
      changed();
    },
    money: () => state.money,
    stomach: () => state.stomach,
    fine(sum) {
      if (sum > 0 && pay(state, sum)) changed();
    },
    earn(sum) {
      state.money += sum;
      changed();
    },
    testShare: topic => shareToday(state.tests, topic, today()),
    payTest(topic, mark) {
      const sum = payTest(state.tests, topic, mark, today());
      state.money += sum;
      changed();
      return sum;
    },
    toggleBag,
    openShop(next = 'machine') {
      if (s.keyboardOwned()) return;
      kind = next;
      shop.open();
      shop.show(state);
    },
    update(elapsed) {
      const dt = Math.min(LONGEST_FRAME_S, Math.max(0, elapsed));
      eating.update(dt);
      hud.setVisible(s.walk && !s.editor);
      hud.setHunger(s.hungerOn);
      warn();
      // Menus, the free camera and the editor stop the clock.
      if (!s.walk || s.editor || s.keyboardOwned() || document.hidden) return;
      const rate = !s.hungerOn ? 0 : s.law?.inCell() ? HUNGER.cellRate : 1;
      const paid = passTime(state, dt, rate);
      if (paid) {
        hud.say(`Допомога від міста: +${paid} ₴`);
        save();
      }
      if (s.hungerOn && state.stomach <= HUNGER.low && !warned) {
        warned = true;
        hud.say('Ви зголодніли: їжу продають автомати 🍔 (на карті, M). З’їжте її із сумки (I)');
      }
      if (s.hungerOn && state.stomach <= 0) {
        if (!s.impacts.kind()) s.vitals?.starve(HUNGER.starveHpPerS * dt);
      }
      unsaved += dt;
      if (unsaved > SAVE_EVERY_S) {
        unsaved = 0;
        save();
      }
      redraw();
    },
    rent(kind) {
      const { unlock, perMin } = RENTAL[kind];
      if (!pay(state, unlock)) {
        hud.say(`Прокат коштує ${unlock} ₴ + ${perMin} ₴/хв. ${EARN}`);
        return false;
      }
      minutes = 0;
      hud.say(`Прокат: −${unlock} ₴, далі ${perMin} ₴ за хвилину`);
      changed();
      return true;
    },
    ticket(fare) {
      if (!pay(state, fare)) return false;
      changed();
      return true;
    },
    say: text => hud.say(text),
    charge(kind, rideS) {
      const due = rideMinutes(rideS);
      if (due <= minutes) return;
      // A ride that has begun is not broken off: the wallet just empties.
      state.money = Math.max(0, state.money - (due - minutes) * RENTAL[kind].perMin);
      minutes = due;
      changed();
    },
    revive() {
      state.stomach = Math.max(state.stomach, HUNGER.afterRespawn);
      warned = state.stomach <= HUNGER.low;
      changed();
    },
  };
}
