// A detention inside the station: the duty desk, the handcuffs and the photo, the walk along the
// corridor, then the cell with its bench, bunk and dinner, and the way out.
import { foodById, FOODS } from '../game/economy';
import type { PlayerState } from '../game/state';
import type { Phase } from '../police/detention';
import { createFoodProps, type FoodProps } from '../render/food-props';
import {
  BENCH_AT,
  BENCH_STAND,
  BUNK_AT,
  BUNK_STAND,
  BUNK_TOP_M,
  CELL_STAND,
  DESK_STAND,
  LEAD_WAY,
  PHOTO_STAND,
  toLocal,
  yawOf,
  type Spot,
} from '../site/police/plan';
import type { StationSite } from '../site/police/site';
import { createCustodyViews, type ViewName } from './custody-views';
import type { Session } from './session';

const WALK_MPS = 1.6;
/** After a jump to a seat the body still counts as moving for this long, s. */
const SETTLE_S = 0.7;
const PHOTO_AT_S = 5.5;
const BELONGINGS_AT_S = 8;
const DINNER_S = 9;
const DINNER_FOOD = 45;
/** The dinner comes this long into the sentence, s. */
export const DINNER_AFTER_S = 15;

export interface Inside {
  /** Takes the player into the house; false while it is not built. */
  enter(): boolean;
  inside(): boolean;
  /** One step of a stage in the house; true when its action is over. */
  step(phase: Phase, dt: number): boolean;
  /** A new stage begins. */
  begin(phase: Phase): void;
  sit(): void;
  lie(): void;
  /** Takes the dinner; false when there is none. */
  eat(): boolean;
  /** Whether a dinner waits. */
  dinner(): boolean;
  /** Whether the player has walked out of the house. */
  walkedOut(): boolean;
  caption(): string | null;
  /** Stands up and forgets the views. */
  rise(): void;
  leave(): void;
}

export interface InsideOptions {
  station: StationSite;
  /** A short dark, as of a door or a flash. */
  blink(): void;
  feed(food: number): void;
}

export function createInside(s: Session, { station, blink, feed }: InsideOptions): Inside {
  let timeS = 0;
  let phase: Phase = 'walkIn';
  let way: { u: number; v: number }[] = [];
  let at = { u: DESK_STAND.u, v: DESK_STAND.v };
  let line: string | null = null;
  let flashed = false;
  let dinnerState: 'none' | 'brought' | 'eating' | 'done' = 'none';
  let cellS = 0;
  let meal = 0;
  let pending: { clip: 'sit_bench' | 'lie_bunk' | 'sit_eat'; inS: number } | null = null;
  let props: FoodProps | null = null;
  const watch = createCustodyViews(s, () => station.floor());
  const show = (state: PlayerState): void => {
    s.previous = s.current = state;
  };
  const put = (u: number, v: number, yaw: number): void => {
    at = { u, v };
    station.walker!.place(u, v, yaw);
    show(station.walker!.get());
  };
  const stand = (spot: Spot): void => put(spot.u, spot.v, spot.yaw);
  /** A step along `way`; true at its end. */
  const walk = (dt: number): boolean => {
    let left = WALK_MPS * dt;
    while (way.length > 0 && left > 0) {
      const next = way[0]!;
      const du = next.u - at.u;
      const dv = next.v - at.v;
      const far = Math.hypot(du, dv);
      const step = Math.min(far, left);
      if (far > 0) put(at.u + (du / far) * step, at.v + (dv / far) * step, yawOf(du, dv));
      left -= step;
      if (step >= far) way.shift();
      else break;
    }
    return way.length === 0;
  };

  const rise = (): void => {
    station.walker?.stand();
  };
  /** Sits or lies on furniture, watched from the corridor. */
  const settle = (
    spot: Spot,
    lift: number,
    from: Spot,
    clip: NonNullable<typeof pending>['clip'],
    view: ViewName,
  ): boolean => {
    const walker = station.walker;
    if (!walker || (phase !== 'cell' && phase !== 'open')) return false;
    s.emotes?.stop();
    s.playerCamera.body.stop();
    walker.seat(spot, lift, from, () => {
      pending = null;
      if (dinnerState === 'eating') dinnerState = 'done';
      props?.hide();
      s.playerCamera.body.stop();
      watch(null);
    });
    show(walker.get());
    pending = { clip, inS: SETTLE_S };
    watch(view);
    return true;
  };

  const dinnerStep = (dt: number): void => {
    cellS += dt;
    if (dinnerState === 'none' && cellS > DINNER_AFTER_S) {
      dinnerState = 'brought';
      station.house!.people.duty('meal');
    }
    if (dinnerState !== 'eating') return;
    meal += dt;
    const body = s.playerCamera.body;
    const food = FOODS.find(each => each.eating === 'eat_bowl');
    if (food) {
      const feet = body.at();
      props ??= createFoodProps(s.scene);
      props.show(foodById(food.id)!, body, feet, feet.yaw);
    }
    // Two bowls' worth of spoonfuls, then the bowl goes back.
    if (meal > DINNER_S / 2 && meal - dt <= DINNER_S / 2) pending = { clip: 'sit_eat', inS: 0 };
    if (meal < DINNER_S) return;
    dinnerState = 'done';
    props?.hide();
    feed(DINNER_FOOD);
    pending = { clip: 'sit_bench', inS: 0 };
  };

  return {
    enter() {
      if (s.site === station) return true;
      const walker = station.admit();
      if (!walker) return false;
      s.site = station;
      s.input.setLook(DESK_STAND.yaw, 0);
      stand(DESK_STAND);
      return true;
    },
    inside: () => s.site === station,
    begin(next) {
      phase = next;
      timeS = 0;
      line = null;
      const house = station.house;
      const walker = station.walker;
      if (!house || !walker) return;
      if (next === 'desk') {
        stand(DESK_STAND);
        house.people.duty('desk');
        watch('desk');
      } else if (next === 'process') {
        house.doors.set('staff', true);
        house.people.duty('photo');
        way = [{ u: 10.8, v: 4.1 }, { u: 14.8, v: 3.9 }, { u: 14.8, v: 1 }, PHOTO_STAND];
        watch('process');
      } else if (next === 'lead') {
        house.doors.set('cell', true);
        house.people.duty('lead');
        way = [...LEAD_WAY];
        watch(null);
      } else if (next === 'cell') {
        stand(CELL_STAND);
        s.input.setLook(CELL_STAND.yaw, -0.25);
        house.doors.set('cell', false);
        house.doors.set('staff', false);
        house.people.duty('calm');
        walker.open.cell = walker.open.staff = false;
        watch(null);
      } else if (next === 'open') {
        house.doors.set('cell', true);
        house.doors.set('staff', true);
        house.people.duty('open');
        walker.open.cell = walker.open.staff = true;
        rise();
      }
    },
    step(current, dt) {
      if (current !== phase) this.begin(current);
      timeS += dt;
      if (pending && (pending.inS -= dt) <= 0) {
        s.playerCamera.body.act(pending.clip, { hold: true });
        pending = null;
      }
      if (!station.walker || !station.house) return false;
      if (current === 'desk') {
        line = 'Черговий записує твоє ім’я';
        return false;
      }
      if (current === 'process') {
        const there = walk(dt);
        if (timeS < 3) line = 'До кімнати оформлення';
        else if (timeS < PHOTO_AT_S) {
          line = 'Наручники знято';
          s.playerCamera.body.cuff(false);
          if (there && s.playerCamera.body.acting() !== 'rub_wrists') {
            stand(PHOTO_STAND);
            s.playerCamera.body.act('rub_wrists');
          }
        } else if (timeS < BELONGINGS_AT_S) {
          line = 'Фото: дивись у камеру 📸';
          if (!flashed) {
            flashed = true;
            stand(PHOTO_STAND);
            s.playerCamera.body.stop();
            blink();
          }
        } else {
          line = 'Речі — в лоток. Повернемо на виході';
          if (flashed) {
            flashed = false;
            way = [
              { u: 15, v: 3 },
              { u: 17.8, v: 3.7 },
            ];
            watch('lockers');
          }
        }
        return false;
      }
      if (current === 'lead') {
        line = 'Тебе ведуть до камери';
        const there = walk(dt);
        const { u, v } = toLocal(s.current!.x, s.current!.z);
        station.house.people.follow(u + 0.2, v - 1);
        return there;
      }
      if (current === 'cell') {
        dinnerStep(dt);
        line = dinnerState === 'brought' ? 'Обід! Поїсти можна на лаві' : null;
      } else if (current === 'open') line = '🔓 Камера відчинена. Вихід — через головні двері';
      return false;
    },
    sit: () => void settle(BENCH_AT, 0, BENCH_STAND, 'sit_bench', 'bench'),
    lie: () => void settle(BUNK_AT, BUNK_TOP_M, BUNK_STAND, 'lie_bunk', 'bunk'),
    eat() {
      if (dinnerState !== 'brought') return false;
      if (!settle(BENCH_AT, 0, BENCH_STAND, 'sit_eat', 'bench')) return false;
      dinnerState = 'eating';
      meal = 0;
      return true;
    },
    dinner: () => phase === 'cell' && dinnerState === 'brought',
    walkedOut() {
      const state = station.walker?.get();
      return !state || toLocal(state.x, state.z).v < -0.45;
    },
    caption: () => line,
    rise,
    leave() {
      rise();
      // A later visitor finds the house locked up again.
      station.house?.doors.set('cell', false);
      station.house?.doors.set('staff', false);
      props?.dispose();
      props = null;
      s.playerCamera.setScene(null);
      if (s.site === station) s.site = null;
      station.leave();
    },
  };
}
