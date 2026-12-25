// The one place that decides whether what a player says has happened. Today it believes everybody
// and settles only who was first; the checks of distance, speed and rate of later releases belong
// here, and neither the messages nor the game change for them. Pure.
import type { Denial, GameEvent, MovedCar, Player } from '../../app/src/net/protocol';

export interface Witnessed {
  x: number;
  z: number;
  mode: string;
  at: number;
}

export interface Case {
  by: Player;
  players: readonly Player[];
  cars: ReadonlyMap<string, MovedCar>;
  /** Last known places by player, for the checks to come. */
  seen: ReadonlyMap<number, Witnessed>;
}

/** Null: it has happened. */
export function judge(event: GameEvent, { by, players, cars }: Case): Denial | null {
  switch (event.k) {
    case 'drive': {
      if (by.seat) return 'wrong';
      const moved = event.key === null ? undefined : cars.get(event.key);
      return moved && !moved.spot ? 'busy' : null;
    }
    case 'park':
      return by.car ? null : 'wrong';
    case 'sit': {
      const driver = players.find(player => player.id === event.driver);
      if (!driver?.car || driver.id === by.id || by.car) return 'wrong';
      const taken = players.some(
        ({ id, seat }) =>
          id !== by.id && seat?.driver === event.driver && seat.place === event.place,
      );
      return taken ? 'busy' : null;
    }
    case 'stand':
      return by.seat ? null : 'wrong';
    default:
      return null;
  }
}
