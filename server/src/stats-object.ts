// The Durable Object of the statistics: the store plus an alarm that adds up what has come in.
// It keeps no timers, so it sleeps between packets and costs nothing then.
import { DurableObject, type DurableState } from 'cloudflare:workers';
import type { Packet } from '../../app/src/stats/packet';
import { createStatsStore, type Report, type StatsStore } from './stats-store';

const MERGE_EVERY_MS = 15 * 60_000;
/** Pause between portions when many packets wait, ms. */
const NEXT_PORTION_MS = 5_000;

export class Stats extends DurableObject {
  private readonly store: StatsStore;

  constructor(ctx: DurableState, env: unknown) {
    super(ctx, env);
    const { storage } = ctx;
    this.store = createStatsStore({
      all: (query, ...bindings) => storage.sql.exec(query, ...bindings).toArray(),
      transaction: run => storage.transactionSync(run),
    });
  }

  async accept(packet: Packet): Promise<boolean> {
    const taken = this.store.accept(packet, Date.now());
    if (taken && (await this.ctx.storage.getAlarm()) === null)
      await this.ctx.storage.setAlarm(Date.now() + MERGE_EVERY_MS);
    return taken;
  }

  report(from: string, to: string): Report {
    return this.store.report(from, to);
  }

  async alarm(): Promise<void> {
    if (this.store.merge(Date.now())) await this.ctx.storage.setAlarm(Date.now() + NEXT_PORTION_MS);
  }
}
