// The shop of a vending machine and the bag of food: two small panels of buttons.
import {
  BAG_SLOTS,
  stock,
  SHOP_NAMES,
  type Shop,
  healing,
  foodById,
  type Economy,
} from '../game/economy';
import { formatDistanceKm } from '../drive/city-places';
import { COURIER_NAME, orderLength, TARIFFS, type Order, type Trip } from '../game/orders';
import './economy.css';
import { pushEscapeLayer } from './escape';
import { mountHud, unmountHud } from './hud-regions';

export interface FoodPanel<State = Economy> {
  readonly isOpen: boolean;
  open(): void;
  close(): void;
  show(state: State): void;
  dispose(): void;
}

interface Item {
  icon: string;
  name: string;
  note: string;
  dim?: boolean;
  choose?: () => void;
}

interface Options<State> {
  id: string;
  title: string;
  /** The key that also closes it. */
  key: string;
  items(state: State): { heading: string; items: Item[] };
  onOpen(): void;
  onClose(): void;
}

function createPanel<State = Economy>(options: Options<State>): FoodPanel<State> {
  const panel = document.createElement('div');
  panel.id = options.id;
  panel.className = 'bell-food';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', options.title);
  panel.hidden = true;
  const head = document.createElement('div');
  head.className = 'bell-food__head';
  const title = document.createElement('span');
  const shut = document.createElement('button');
  shut.type = 'button';
  shut.className = 'bell-food__close';
  shut.textContent = '✕';
  shut.setAttribute('aria-label', 'Закрити');
  head.append(title, shut);
  const grid = document.createElement('div');
  grid.className = 'bell-food__grid';
  panel.append(head, grid);
  mountHud(panel, 'center');
  let leaveEscape: (() => void) | null = null;

  const close = (): void => {
    if (panel.hidden) return;
    panel.hidden = true;
    leaveEscape?.();
    leaveEscape = null;
    removeEventListener('keydown', onKeyDown);
    options.onClose();
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== options.key || event.repeat) return;
    event.preventDefault();
    // Not the same key again in the handler that opens.
    event.stopImmediatePropagation();
    close();
  };
  shut.onclick = close;

  return {
    get isOpen() {
      return !panel.hidden;
    },
    open() {
      if (!panel.hidden) return;
      panel.hidden = false;
      leaveEscape = pushEscapeLayer(close);
      // After the event that opened it has gone by.
      queueMicrotask(() => !panel.hidden && addEventListener('keydown', onKeyDown));
      options.onOpen();
    },
    close,
    show(state) {
      const { heading, items } = options.items(state);
      title.textContent = heading;
      grid.replaceChildren(
        ...items.map(item => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'bell-food__item';
          button.disabled = !item.choose;
          button.toggleAttribute('data-dim', item.dim === true);
          for (const [cls, text] of [
            ['icon', item.icon],
            ['name', item.name],
            ['note', item.note],
          ]) {
            const span = document.createElement('span');
            span.className = `bell-food__${cls}`;
            span.textContent = text!;
            button.append(span);
          }
          if (item.choose) button.onclick = item.choose;
          return button;
        }),
      );
    },
    dispose() {
      close();
      unmountHud(panel);
    },
  };
}

interface Hooks {
  onOpen(): void;
  onClose(): void;
}

export const createShopPanel = (
  hooks: Hooks & { kind(): Shop; onBuy(id: string): void },
): FoodPanel =>
  createPanel({
    ...hooks,
    id: 'bell-shop',
    title: 'Купити їжу',
    key: 'KeyG',
    items: state => ({
      heading: `${SHOP_NAMES[hooks.kind()]} · у вас ${state.money} ₴`,
      items: stock(hooks.kind()).map(food => ({
        icon: food.icon,
        name: food.name,
        note: `${food.price} ₴`,
        dim: state.money < food.price,
        choose: () => hooks.onBuy(food.id),
      })),
    }),
  });

export const createBagPanel = (hooks: Hooks & { onEat(slot: number): void }): FoodPanel =>
  createPanel({
    ...hooks,
    id: 'bell-bag',
    title: 'Сумка з їжею',
    key: 'KeyI',
    items: state => ({
      heading: state.bag.length
        ? `Сумка ${state.bag.length}/${BAG_SLOTS} · торкніться, щоб з’їсти`
        : `Сумка порожня · їжу продають автомати`,
      items: Array.from({ length: BAG_SLOTS }, (_, slot): Item => {
        const food = foodById(state.bag[slot] ?? '');
        if (!food) return { icon: '·', name: 'Вільно', note: '' };
        return {
          icon: food.icon,
          name: food.name,
          note: `+${food.food} 🍴 · +${healing(food)} ❤️`,
          choose: () => hooks.onEat(slot),
        };
      }),
    }),
  });

/** Where a tourist goes is heard only in the car. */
const titleOf = ({ kind, client, to }: Order, told = kind !== 'tourist'): string =>
  `${kind === 'courier' ? `«${COURIER_NAME}»: ` : ''}${client.name} → ${told ? to.name : '???'}`;

export interface OrderBoard {
  trip: Trip | null;
  offers: readonly Order[];
}

export const createOrdersPanel = (
  hooks: Hooks & { onTake(order: Order): void; onDrop(): void },
): FoodPanel<OrderBoard> =>
  createPanel<OrderBoard>({
    ...hooks,
    id: 'bell-order-board',
    title: 'Замовлення',
    key: 'KeyJ',
    items: ({ trip, offers }) => ({
      heading: trip
        ? titleOf(trip.order, trip.order.kind !== 'tourist' || trip.stage === 'carry')
        : offers.length
          ? 'Замовлення'
          : 'Поруч ніхто не замовляє',
      items: trip
        ? [{ icon: '✕', name: 'Відмовитися', note: '', choose: hooks.onDrop }]
        : offers.map(order => ({
            icon: foodById(order.client.food ?? '')?.icon ?? TARIFFS[order.kind].icon,
            name: titleOf(order),
            note: `${formatDistanceKm(orderLength(order))} · ${order.fare} + ${order.tip} ₴`,
            choose: () => hooks.onTake(order),
          })),
    }),
  });
