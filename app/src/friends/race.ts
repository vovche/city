// Multiplayer street race runtime controller: events, checkpoints, 3D gates, and HUD.
import type { Session } from '../app/session';
import type { Denial, GameEvent } from '../net/protocol';
import type { RoomLink } from '../net/room-link';
import { createRaceUi, type RaceHudState } from '../ui/friends/race';
import {
  createRaceState,
  decodeRacePhrase,
  encodeRacePhrase,
  formatRaceTime,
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
  frame(): void;
  reset(): void;
  dispose(): void;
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
      if (!RACE_TRACKS.some(t => t.id === trackId) || !takeCooldown()) return;
      link.event({ k: 'phrase', n: encodeRacePhrase({ kind: 'start', track: trackId }) });
    },
    onCancel() {
      if (!takeCooldown()) return;
      link.event({ k: 'phrase', n: encodeRacePhrase({ kind: 'cancel' }) });
    },
    onDnf() {
      link.event({ k: 'phrase', n: encodeRacePhrase({ kind: 'dnf' }) });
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

  const onEvent = (by: number, at: number, e: GameEvent): void => {
    if (e.k !== 'phrase') return;
    const cmd = decodeRacePhrase(e.n);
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
          pendingCpId = link.event({
            k: 'phrase',
            n: encodeRacePhrase({ kind: 'checkpoint', cp: mine.nextCp }),
          });
        } else if (mine.nextCp === lastIdx && !sentFinish) {
          sentFinish = true;
          pendingFinishId = link.event({ k: 'phrase', n: encodeRacePhrase({ kind: 'finish' }) });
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

  return {
    panel: ui.panel,
    onEvent,
    onDenied,
    frame,
    reset,
    dispose() {
      view.dispose();
      ui.dispose();
    },
  };
}
