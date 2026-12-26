// How many stops one settlement may have.
import type { BusNetwork, SettlementKind } from './types';

export const STOP_LIMIT: Record<SettlementKind, number> = {
  village: 2,
  district: 3,
  regional: 4,
};

/** One line for each settlement with more stops than it may have. */
export function stopLimitProblems(network: BusNetwork): string[] {
  const count = new Map<string, { kind: SettlementKind; stops: number }>();
  for (const stop of network.stops) {
    const known = count.get(stop.settlement);
    if (known) known.stops++;
    else count.set(stop.settlement, { kind: stop.settlementKind, stops: 1 });
  }
  return [...count]
    .filter(([, { kind, stops }]) => stops > STOP_LIMIT[kind])
    .map(([name, { kind, stops }]) => `${name}: ${stops} > ${STOP_LIMIT[kind]}`);
}
