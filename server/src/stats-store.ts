// The statistics in SQLite. A packet costs one written row and one deleted; the sums of a day are
// three rows, whatever the number of players. No clock and no Cloudflare here, so tests run in Bun.
import { parsePacket, type Packet } from '../../app/src/stats/packet';
import { addPackets, addSums, emptySums, type Counts, type Sums } from './tally';

export interface Sql {
  all(query: string, ...bindings: (string | number)[]): Record<string, unknown>[];
  /** All or nothing. */
  transaction(run: () => void): void;
}

/** Packets a day; the rest of the free daily limits belongs to the rooms. */
export const MOST_PACKETS_A_DAY = 30_000;
/** Packets added up in one go: the time of the processor is limited too. */
export const BATCH = 100;
/** Older days become months. */
export const KEEP_DAYS = 90;
const DAY_MS = 24 * 3600_000;
const PARTS = ['counters', 'cells', 'stuck'] as const;

export const dayOf = (now: number): string => new Date(now).toISOString().slice(0, 10);

export interface Period {
  /** `2026-12-25`, or `2026-12` for a month. */
  name: string;
  counters: Counts;
}

export interface Report {
  periods: Period[];
  cells: Counts;
  stuck: Counts;
}

export interface StatsStore {
  /** False: enough for today. */
  accept(packet: Packet, now: number): boolean;
  /** Adds waiting packets to the days; true when some are left. */
  merge(now: number): boolean;
  report(from: string, to: string): Report;
}

export function createStatsStore(sql: Sql, most = MOST_PACKETS_A_DAY): StatsStore {
  sql.all(
    'CREATE TABLE IF NOT EXISTS inbox (id INTEGER PRIMARY KEY, day TEXT NOT NULL, packet TEXT NOT NULL)',
  );
  sql.all(
    'CREATE TABLE IF NOT EXISTS sums (period TEXT, part TEXT, json TEXT NOT NULL, PRIMARY KEY (period, part)) WITHOUT ROWID',
  );
  let today = '';
  let count = 0;

  const readPart = (period: string, part: string): Counts => {
    const row = sql.all('SELECT json FROM sums WHERE period = ? AND part = ?', period, part)[0];
    return row ? (JSON.parse(String(row.json)) as Counts) : {};
  };
  const read = (period: string): Sums => ({
    counters: readPart(period, 'counters'),
    cells: readPart(period, 'cells'),
    stuck: readPart(period, 'stuck'),
  });
  const write = (period: string, sums: Sums): void => {
    for (const part of PARTS)
      sql.all(
        'INSERT INTO sums VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET json = excluded.json',
        period,
        part,
        JSON.stringify(sums[part]),
      );
  };
  /** One day a call: the next merge takes the next one. */
  const foldOldDay = (now: number): void => {
    const oldest = dayOf(now - KEEP_DAYS * DAY_MS);
    const row = sql.all(
      'SELECT period FROM sums WHERE length(period) = 10 AND period < ? ORDER BY period LIMIT 1',
      oldest,
    )[0];
    if (!row) return;
    const day = String(row.period);
    const month = read(day.slice(0, 7));
    addSums(month, read(day));
    write(day.slice(0, 7), month);
    sql.all('DELETE FROM sums WHERE period = ?', day);
  };

  return {
    accept(packet, now) {
      const day = dayOf(now);
      if (day !== today) {
        // After a sleep or at midnight: what is known about this day.
        const waiting = sql.all('SELECT count(*) AS n FROM inbox WHERE day = ?', day)[0];
        count = (readPart(day, 'counters').packets ?? 0) + Number(waiting?.n ?? 0);
        today = day;
      }
      if (count >= most) return false;
      count++;
      sql.all('INSERT INTO inbox (day, packet) VALUES (?, ?)', day, JSON.stringify(packet));
      return true;
    },
    merge(now) {
      const rows = sql.all('SELECT id, day, packet FROM inbox ORDER BY id LIMIT ?', BATCH);
      sql.transaction(() => {
        for (const day of new Set(rows.map(row => String(row.day)))) {
          const packets = rows
            .filter(row => row.day === day)
            .map(row => parsePacket(String(row.packet)))
            .filter(packet => packet !== null);
          const sums = read(day);
          addPackets(sums, packets);
          write(day, sums);
        }
        const last = rows.at(-1);
        if (last) sql.all('DELETE FROM inbox WHERE id <= ?', Number(last.id));
        foldOldDay(now);
      });
      return rows.length === BATCH;
    },
    report(from, to) {
      const names = sql
        .all(
          "SELECT DISTINCT period FROM sums WHERE period BETWEEN ? AND ? AND part = 'counters' ORDER BY period",
          from,
          to,
        )
        .map(row => String(row.period));
      const total = emptySums();
      const periods = names.map(name => {
        const sums = read(name);
        addSums(total, { ...emptySums(), cells: sums.cells, stuck: sums.stuck });
        return { name, counters: sums.counters };
      });
      return { periods, cells: total.cells, stuck: total.stuck };
    },
  };
}
