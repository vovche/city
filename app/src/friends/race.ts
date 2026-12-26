// Multiplayer street race runtime controller: events, checkpoints, 3D gates, and HUD.
import type { Session } from '../app/session';
import type { Denial, GameEvent } from '../net/protocol';
import type { RoomLink } from '../net/room-link';
import { createRaceUi, type RaceHudState } from '../ui/friends/race';
import {
  COUNTDOWN_MS,
  createRaceState,
  formatRaceTime,
  type RaceCommand,
  type RacePhase,
  type RaceStanding,
} from './race-logic';
import { buildTrackCheckpoints, defaultTrackIndex, RACE_TRACKS } from './race-tracks';
import type { Checkpoint, RaceTrack } from './race-tracks';
import { createRaceView, type GateTarget } from './race-view';

const COOLDOWN_MS = 2_000;
const RETRY_BACKOFF_MS = 500;
const GO_BANNER_MS = 1_500;
const MAX_STANDINGS = 8;

const HIDDEN_HUD: RaceHudState = {
  visible: false,
  title: '',
  phaseLabel: '',
  progress: '',
  timer: '',
  warning: '',
  canDnf: false,
  canCancel: false,
  rows: [],
};

export interface FriendsRace {
  panel: HTMLElement;
  onEvent(by: number, at: number, e: GameEvent): void;
  onDenied(id: number, why: Denial): void;
  sync(): void;
  frame(): void;
  reset(): void;
  dispose(): void;
}

function eventToCommand(e: GameEvent): RaceCommand | null {
  switch (e.k) {
    case 'raceStart':
      return { kind: 'start', track: e.track };
    case 'raceCancel':
      return { kind: 'cancel' };
    case 'raceCp':
      return { kind: 'checkpoint', cp: e.cp };
    case 'raceFinish':
      return { kind: 'finish' };
    case 'raceDnf':
      return { kind: 'dnf' };
    default:
      return null;
  }
}

function phaseText(phase: RacePhase, goAt: number, now: number): string {
  if (phase === 'countdown') return `Старт через ${Math.max(1, Math.ceil((goAt - now) / 1000))}…`;
  if (phase === 'running') return now - goAt < GO_BANNER_MS ? 'ПОЇХАЛИ!' : 'Гонка';
  return 'Фініш!';
}

function rowStatus(row: RaceStanding): string {
  if (row.finishMs !== null) return formatRaceTime(row.finishMs);
  return row.dnf ? 'зійшов' : `${row.nextCp}/${row.totalCp}`;
}

export function createFriendsRace(
  s: Session,
  link: RoomLink,
  notify: (text: string) => void,
): FriendsRace {
  const state = createRaceState();
  const view = createRaceView(s.scene);
  let track: RaceTrack | null = null;
  let built: { points: Checkpoint[]; lengthM: number } | null = null;
  let sentCp = -1;
  let pendingCpId = -1;
  let sentFinish = false;
  let pendingFinishId = -1;
  let retryAt = 0;
  let cooldownUntil = 0;
  let lastGateKey = '';
  let lastHud: RaceHudState = HIDDEN_HUD;
  let lastSelected: number | undefined;
  let lastSig = '';

  const isBusy = (): boolean => performance.now() < cooldownUntil;

  const pushUi = (hud: RaceHudState, busy: boolean, selected?: number): void => {
    lastHud = hud;
    lastSelected = selected;
    const sig = JSON.stringify([hud, busy, selected ?? -1]);
    if (sig === lastSig) return;
    lastSig = sig;
    ui.update(hud, busy, selected);
  };

  const takeCooldown = (): boolean => {
    if (isBusy()) return false;
    cooldownUntil = performance.now() + COOLDOWN_MS;
    lastSig = '';
    pushUi(lastHud, true, lastSelected);
    return true;
  };

  const ui = createRaceUi({
    tracks: RACE_TRACKS,
    defaultTrack: defaultTrackIndex(link.room.seed),
    onStart(trackId) {
      const chosen = RACE_TRACKS[trackId];
      if (!chosen || !takeCooldown()) return;
      link.event({ k: 'raceStart', track: trackId, checkpoints: chosen.checkpoints });
    },
    onCancel() {
      if (!takeCooldown()) return;
      link.event({ k: 'raceCancel' });
    },
    onDnf() {
      link.event({ k: 'raceDnf' });
    },
  });

  const gate = (pt: Checkpoint, radiusM: number, isFinish: boolean): GateTarget => ({
    x: pt.x,
    y: s.collision?.walkHeight(pt.x, pt.z) ?? s.collision?.heightAt(pt.x, pt.z) ?? 0,
    z: pt.z,
    yaw: pt.yaw,
    radiusM,
    isFinish,
  });

  const clearPending = (): void => {
    sentCp = -1;
    pendingCpId = -1;
    sentFinish = false;
    pendingFinishId = -1;
    retryAt = 0;
  };

  const clearTrack = (): void => {
    track = built = null;
    clearPending();
    lastGateKey = '';
    lastSig = '';
    view.setGates(null, null);
  };

  const sync = (): void => {
    const r = link.race;
    const chosen = r ? RACE_TRACKS[r.track] : undefined;
    if (!r || !chosen || chosen.checkpoints !== r.checkpoints) {
      if (state.snapshot().phase !== 'idle' || track !== null) {
        state.reset();
        clearTrack();
      }
      return;
    }
    const prev = state.snapshot();
    const sameRace =
      prev.phase !== 'idle' &&
      prev.trackIndex === r.track &&
      prev.startedBy === r.startedBy &&
      prev.goAt === r.goAt;
    const ids = r.players.map(p => p.id);
    state.apply(r.startedBy, r.goAt - COUNTDOWN_MS, { kind: 'start', track: r.track }, ids);
    const lastIdx = r.checkpoints - 1;
    for (const entry of r.players) {
      const cpAt = Math.max(r.goAt, entry.lastCpAt);
      const cpCount = entry.finishMs !== null ? lastIdx : Math.min(entry.nextCp, lastIdx);
      for (let cp = 0; cp < cpCount; cp++) {
        state.apply(entry.id, cpAt, { kind: 'checkpoint', cp }, ids);
      }
      if (entry.finishMs !== null) {
        state.apply(entry.id, r.goAt + entry.finishMs, { kind: 'finish' }, ids);
      } else if (entry.dnf) {
        state.apply(entry.id, cpAt, { kind: 'dnf' }, ids);
      }
    }
    state.prune(new Set(r.players.filter(p => !p.left).map(p => p.id)));
    if (!sameRace || track?.id !== chosen.id || !built) {
      track = chosen;
      built = buildTrackCheckpoints(chosen);
      clearPending();
      lastGateKey = '';
    }
    lastSig = '';
  };

  const onEvent = (by: number, at: number, e: GameEvent): void => {
    const cmd = eventToCommand(e);
    if (!cmd) return;
    const applied = state.apply(by, at, cmd, link.players.keys());
    if (!applied) {
      // Recover if our checkpoint/finish arrived slightly before server goAt.
      if (by === link.you && cmd.kind === 'checkpoint' && sentCp === cmd.cp) {
        sentCp = -1;
        pendingCpId = -1;
        retryAt = link.roomNow() + RETRY_BACKOFF_MS;
      } else if (by === link.you && cmd.kind === 'finish' && sentFinish) {
        sentFinish = false;
        pendingFinishId = -1;
        retryAt = link.roomNow() + RETRY_BACKOFF_MS;
      }
      return;
    }
    lastSig = '';
    if (cmd.kind === 'start') {
      track = RACE_TRACKS[cmd.track]!;
      built = buildTrackCheckpoints(track);
      clearPending();
      lastGateKey = '';
      if (e.k === 'raceStart' && e.checkpoints === built.points.length)
        notify('Гонка: ' + track.name);
    } else if (cmd.kind === 'cancel') {
      clearTrack();
    } else if (cmd.kind === 'checkpoint' && by === link.you) {
      pendingCpId = -1;
    } else if (cmd.kind === 'finish' && by === link.you) {
      pendingFinishId = -1;
      notify('Фініш! ' + formatRaceTime(state.progress(by)?.finishMs ?? 0));
    }
  };

  const onDenied = (id: number, _why: Denial): void => {
    if (id === pendingCpId) {
      sentCp = -1;
      pendingCpId = -1;
      retryAt = link.roomNow() + RETRY_BACKOFF_MS;
    } else if (id === pendingFinishId) {
      sentFinish = false;
      pendingFinishId = -1;
      retryAt = link.roomNow() + RETRY_BACKOFF_MS;
    }
  };

  const frame = (): void => {
    const now = link.roomNow();
    state.prune(new Set(link.players.keys()));
    const phase = state.phase(now);
    const busy = isBusy();
    if (phase === 'idle' || !built || !track) {
      if (lastGateKey) {
        lastGateKey = '';
        view.setGates(null, null);
      }
      pushUi(HIDDEN_HUD, busy);
      return;
    }

    const snap = state.snapshot();
    const mine = state.progress(link.you);
    const car = s.driveActive && s.drive ? s.drive.pose() : null;
    const lastIdx = built.points.length - 1;
    const active = !!mine && !mine.dnf && mine.finishMs === null;

    if (phase === 'running' && active && car && now >= retryAt) {
      const cp = built.points[mine.nextCp];
      if (cp && Math.hypot(car.x - cp.x, car.z - cp.z) <= track.radiusM) {
        if (mine.nextCp < lastIdx && sentCp < mine.nextCp) {
          sentCp = mine.nextCp;
          pendingCpId = link.event({ k: 'raceCp', cp: mine.nextCp });
        } else if (mine.nextCp === lastIdx && !sentFinish) {
          sentFinish = true;
          pendingFinishId = link.event({ k: 'raceFinish' });
        }
      }
    }

    const curPt = active ? built.points[mine.nextCp] : undefined;
    const nextPt = active ? built.points[mine.nextCp + 1] : undefined;
    const gateKey = curPt ? `${track.id}:${mine!.nextCp}` : '';
    if (gateKey !== lastGateKey) {
      lastGateKey = gateKey;
      view.setGates(
        curPt ? gate(curPt, track.radiusM, mine!.nextCp === lastIdx) : null,
        nextPt ? gate(nextPt, track.radiusM, mine!.nextCp + 1 === lastIdx) : null,
      );
    }

    const pos = car ?? s.site?.get() ?? s.current;
    const dist =
      pos && curPt ? ` · ${Math.round(Math.hypot(pos.x - curPt.x, pos.z - curPt.z))} м` : '';
    const progress =
      mine?.finishMs != null
        ? 'Фініш: ' + formatRaceTime(mine.finishMs)
        : mine?.dnf
          ? 'Зійшов'
          : mine
            ? `Чекпоінт ${mine.nextCp + 1}/${snap.totalCp}${dist}`
            : '';

    const rows = state
      .standings()
      .slice(0, MAX_STANDINGS)
      .map(row => ({
        nick: link.players.get(row.id)?.nick ?? 'Гравець',
        status: rowStatus(row),
        own: row.id === link.you,
      }));

    const timer =
      phase === 'countdown'
        ? '0:00.0'
        : mine?.finishMs != null
          ? formatRaceTime(mine.finishMs)
          : phase === 'finished'
            ? '—'
            : formatRaceTime(now - snap.goAt);

    pushUi(
      {
        visible: true,
        title: track.name,
        phaseLabel: phaseText(phase, snap.goAt, now),
        timer,
        progress,
        warning: phase === 'running' && active && !car ? 'Повернися в машину, щоб продовжити' : '',
        canDnf: phase === 'running' && active,
        canCancel: phase === 'countdown' || phase === 'running',
        rows,
      },
      busy,
      track.id,
    );
  };

  const reset = (): void => {
    state.reset();
    cooldownUntil = 0;
    clearTrack();
    lastHud = HIDDEN_HUD;
    lastSelected = undefined;
    lastSig = JSON.stringify([HIDDEN_HUD, false, -1]);
    ui.update(HIDDEN_HUD, false);
  };

  if (link.race) sync();

  return {
    panel: ui.panel,
    onEvent,
    onDenied,
    sync,
    frame,
    reset,
    dispose() {
      view.dispose();
      ui.dispose();
    },
  };
}
