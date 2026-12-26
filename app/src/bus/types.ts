// The bus network as data: written by tools/bus/routes.ts into routes.json, read by the game.

export type BusKind = 'city' | 'intercity';
/** A village, a district centre (Okhtyrka) or a regional centre. */
export type SettlementKind = 'village' | 'district' | 'regional';

export interface BusStop {
  id: string;
  name: string;
  settlement: string;
  settlementKind: SettlementKind;
  /** Where the sign stands, beside the road. */
  x: number;
  z: number;
  /** Heading of the outbound buses that stop here (yaw 0 looks to -z). */
  yaw: number;
  /** The map has no shelter here: the game puts one up. */
  shelter: boolean;
}

export interface RouteStop {
  stop: string;
  /** Distance along the loop to where the bus stands, m. */
  s: number;
  terminal: boolean;
  /** Name of the terminal the bus goes to from here. */
  towards: string;
}

export interface BusRoute {
  id: string;
  number: string;
  kind: BusKind;
  name: string;
  /** Price of a ticket, ₴. */
  fare: number;
  /** A closed loop in the lane driven: [x, z, speed limit m/s]. */
  points: [number, number, number][];
  /** In the order the bus meets them; the first one is at distance 0. */
  stops: RouteStop[];
}

export interface BusNetwork {
  stops: BusStop[];
  routes: BusRoute[];
}
