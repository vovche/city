// Race phrase codec and pure multiplayer race state machine.
// Pure: no Babylon imports.
import { RACE_TRACKS } from './race-tracks';

// Reserved `phrase` indices (0..7 are QUICK_PHRASES, 8..19 headroom).
export const RACE_START_BASE = 20;
export const RACE_CANCEL = 24;
export const RACE_CP_BASE = 30;
export const RACE_FINISH = 50;
export const RACE_DNF = 51;
export const COUNTDOWN_MS = 5000;

const MAX_CHECKPOINT_SLOTS = RACE_FINISH - RACE_CP_BASE;

export type RacePhase = 'idle' | 'countdown' | 'running' | 'finished';

export type RaceCommand =
  | { kind: 'start'; track: number }
  | { kind: 'cancel' }
  | { kind: 'checkpoint'; cp: number }
  | { kind: 'finish' }
  | { kind: 'dnf' };

export interface RaceStanding {
  id: number;
  nextCp: number;
  totalCp: number;
  finishMs: number | null;
  dnf: boolean;
  left: boolean;
}

export interface RaceSnapshot {
  phase: RacePhase;
  trackIndex: number;
  startedBy: number;
  goAt: number;
  totalCp: number;
}

export interface RaceState {
  snapshot(): RaceSnapshot;
  phase(now: number): RacePhase;
  apply(by: number, at: number, cmd: RaceCommand, playerIds: Iterable<number>): boolean;
  progress(id: number): RaceStanding | null;
  standings(): RaceStanding[];
  prune(presentIds: ReadonlySet<number>): void;
  reset(): void;
}

interface PlayerEntry {
  id: number;
  nextCp: number;
  lastCpAt: number;
  finishMs: number | null;
  dnf: boolean;
  left: boolean;
}

export function encodeRacePhrase(cmd: RaceCommand): number {
  switch (cmd.kind) {
    case 'start':
      if (!Number.isInteger(cmd.track) || cmd.track < 0 || cmd.track >= RACE_TRACKS.length) {
        throw new RangeError(`Invalid race track index: ${cmd.track}`);
      }
      return RACE_START_BASE + cmd.track;
    case 'cancel':
      return RACE_CANCEL;
    case 'checkpoint':
      if (!Number.isInteger(cmd.cp) || cmd.cp < 0 || cmd.cp >= MAX_CHECKPOINT_SLOTS) {
        throw new RangeError(`Invalid race checkpoint index: ${cmd.cp}`);
      }
      return RACE_CP_BASE + cmd.cp;
    case 'finish':
      return RACE_FINISH;
    case 'dnf':
      return RACE_DNF;
  }
}

export function decodeRacePhrase(n: number): RaceCommand | null {
  if (!Number.isInteger(n)) return null;
  if (n >= RACE_START_BASE && n < RACE_START_BASE + RACE_TRACKS.length) {
    return { kind: 'start', track: n - RACE_START_BASE };
  }
  if (n === RACE_CANCEL) return { kind: 'cancel' };
  if (n >= RACE_CP_BASE && n < RACE_CP_BASE + MAX_CHECKPOINT_SLOTS) {
    return { kind: 'checkpoint', cp: n - RACE_CP_BASE };
  }
  if (n === RACE_FINISH) return { kind: 'finish' };
  if (n === RACE_DNF) return { kind: 'dnf' };
  return null;
}

export function formatRaceTime(ms: number): string {
  const clamped = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  const totalTenths = Math.floor(clamped / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60);
  return `${min}:${String(sec).padStart(2, '0')}.${tenths}`;
}

function standingRank(entry: PlayerEntry): number {
  if (entry.finishMs !== null) return 0;
  if (!entry.dnf && !entry.left) return 1;
  if (entry.dnf) return 2;
  return 3;
}

function toStanding(entry: PlayerEntry, totalCp: number): RaceStanding {
  return {
    id: entry.id,
    nextCp: entry.nextCp,
    totalCp,
    finishMs: entry.finishMs,
    dnf: entry.dnf,
    left: entry.left,
  };
}

export function createRaceState(): RaceState {
  let currentPhase: RacePhase = 'idle';
  let trackIndex = 0;
  let startedBy = -1;
  let goAt = 0;
  let totalCp = 0;
  const players = new Map<number, PlayerEntry>();

  const checkAllDone = (): void => {
    if (currentPhase !== 'countdown' && currentPhase !== 'running') return;
    let activeCount = 0;
    for (const entry of players.values()) {
      if (entry.left) continue;
      activeCount++;
      if (entry.finishMs === null && !entry.dnf) return;
    }
    if (activeCount > 0) currentPhase = 'finished';
  };

  const reset = (): void => {
    currentPhase = 'idle';
    trackIndex = 0;
    startedBy = -1;
    goAt = 0;
    totalCp = 0;
    players.clear();
  };

  return {
    snapshot(): RaceSnapshot {
      return { phase: currentPhase, trackIndex, startedBy, goAt, totalCp };
    },

    phase(now: number): RacePhase {
      if (currentPhase === 'countdown' && now >= goAt) {
        currentPhase = 'running';
      }
      return currentPhase;
    },

    apply(by: number, at: number, cmd: RaceCommand, playerIds: Iterable<number>): boolean {
      if (cmd.kind === 'start') {
        if (!Number.isInteger(cmd.track) || cmd.track < 0 || cmd.track >= RACE_TRACKS.length) {
          return false;
        }
        const track = RACE_TRACKS[cmd.track]!;
        currentPhase = 'countdown';
        trackIndex = cmd.track;
        startedBy = by;
        goAt = at + COUNTDOWN_MS;
        totalCp = track.checkpoints;
        players.clear();
        for (const id of playerIds) {
          players.set(id, { id, nextCp: 0, lastCpAt: 0, finishMs: null, dnf: false, left: false });
        }
        return true;
      }

      if (cmd.kind === 'cancel') {
        if (currentPhase === 'idle') return false;
        reset();
        return true;
      }

      if (currentPhase === 'idle' || currentPhase === 'finished') return false;

      const entry = players.get(by);
      if (!entry || entry.left || entry.dnf || entry.finishMs !== null) return false;

      if (cmd.kind === 'dnf') {
        entry.dnf = true;
        checkAllDone();
        return true;
      }

      if (at < goAt) return false;

      if (cmd.kind === 'checkpoint') {
        if (cmd.cp !== entry.nextCp || cmd.cp >= totalCp - 1) return false;
        if (currentPhase === 'countdown') currentPhase = 'running';
        entry.nextCp = cmd.cp + 1;
        entry.lastCpAt = at;
        return true;
      }

      // cmd.kind === 'finish'
      if (entry.nextCp !== totalCp - 1) return false;
      if (currentPhase === 'countdown') currentPhase = 'running';
      entry.nextCp = totalCp;
      entry.lastCpAt = at;
      entry.finishMs = Math.max(0, at - goAt);
      checkAllDone();
      return true;
    },

    progress(id: number): RaceStanding | null {
      const entry = players.get(id);
      return entry ? toStanding(entry, totalCp) : null;
    },

    standings(): RaceStanding[] {
      const list = [...players.values()];
      list.sort((a, b) => {
        const ra = standingRank(a);
        const rb = standingRank(b);
        if (ra !== rb) return ra - rb;
        if (ra === 0) return a.finishMs! - b.finishMs! || a.id - b.id;
        if (ra === 1) return b.nextCp - a.nextCp || a.lastCpAt - b.lastCpAt || a.id - b.id;
        return (a.left === b.left ? 0 : a.left ? 1 : -1) || a.id - b.id;
      });
      return list.map(entry => toStanding(entry, totalCp));
    },

    prune(presentIds: ReadonlySet<number>): void {
      for (const [id, entry] of players) {
        if (presentIds.has(id)) continue;
        if (entry.finishMs !== null) {
          entry.left = true;
        } else {
          players.delete(id);
        }
      }
      checkAllDone();
    },

    reset,
  };
}
