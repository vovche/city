// The vending machines of the town the page plays. A town without its own list has none.
import { homeOnly, TOWN, type Town } from '../app/town';
import okhtyrka from './vending-spots.json';
// By hand: the fortress, the town hall, Polskyi Rynok, the Novoplanivskyi bridge, then the shops
// and stops of Novyi Plan. Each stands against a plain wall, off the road and away from doors.
import kamianets from './vending-spots-kamianets.json';
import type { Spot } from './vending-spots';

export const machinesOf = (town: Pick<Town, 'id'>): readonly Spot[] =>
  town.id === 'kamianets' ? kamianets : homeOnly(okhtyrka);

export const MACHINES: readonly Spot[] = machinesOf(TOWN);
