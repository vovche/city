import { TICK_DT } from '../game/state';
import { busy, install } from './inspection-road';
import { tone } from '../audio/synth';
import { inspecting, stepEncounter, STILL_MPS } from '../inspection/encounter';
import {
  delivery,
  local,
  offset,
  range,
  roadside,
  type Ground,
  type Place,
} from '../inspection/roadside';
import { STOP_WIDTH_M } from '../inspection/lane';
import { characterAge } from '../render/avatars/character-age';
import { playsRough } from '../render/avatars/player-wardrobe';
import { guide } from './inspection-guide';
import { takeIn, watching } from './inspection-intake';
import { isTextField } from '../ui/escape';
import { createInspectionHud } from '../ui/inspection-hud';
import { drivenSize } from './driving';
import type { Session } from './session';
import { wetAt } from './wet';

const INSPECTOR_SEED = 17301;
const SEARCH_S = 2.2;
const START_S = 4;
const INTERVAL_S = 95;
const SERVED_S = 330;
const RELEASE_M = 104;
const MEET_M = 8;
const ON_FOOT_M = 1.56;
const CUE_HZ = 722;
const DROP_RETRY_S = 1.5;

export function createInspection(s: Session) {
  const wet = wetAt(s);
  const ground: Ground = ({ x, z }, radius, paved) => {
    if (
      !s.collision ||
      (paved && s.surfaceIndex.kindAt?.(x, z) !== 'asphalt') ||
      wet(x, z) ||
      s.collision.fenced(x, z, radius) ||
      !s.collision.isClear(x, z, radius)
    )
      return null;
    return s.surfaceIndex.heightAt(x, z);
  };
  let detention: ReturnType<typeof takeIn> | null = null;
  let live: ReturnType<typeof install> | null = null;
  let hud: ReturnType<typeof createInspectionHud> | null = null;
  let next = START_S,
    vanNext = false,
    presented = false,
    serial = 0;
  const present = () => {
    if (detention) return detention.acknowledge();
    if (live?.state.phase === 'card' && !s.keyboardOwned() && !s.stage) presented = true;
  };
  const key = (e: KeyboardEvent) => {
    if (
      e.code === 'KeyK' &&
      !e.repeat &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !isTextField(e.target)
    )
      present();
  };
  const retire = (delay: number) => {
    removeEventListener('keydown', key);
    detention?.dispose();
    detention = null;
    s.cancelInspection = null;
    if (live?.state.phase === 'duty' || live?.state.phase === 'enlisted')
      s.playerCamera.setServiceUniform(null);
    live?.dispose();
    live = null;
    next = delay;
    presented = false;
    hud?.hide();
  };
  s.inspectorWatching = () => watching(s, live);
  s.mockInspector = () => {
    if (!live || !hud || !watching(s, live)) return;
    const post = live;
    const age = characterAge(s.look);
    detention = takeIn(s, post, hud, choice => {
      detention = null;
      if (choice === 'fine') return retire(INTERVAL_S);
      post.state.phase = 'enlisted';
      post.state.age = age;
      post.state.elapsed = post.state.stopped = post.hudIn = 0;
      post.approved = true;
      s.playerCamera.setServiceUniform('field');
    });
  };
  s.onDispose(() => {
    s.inspectorWatching = s.mockInspector = null;
    retire(0);
    hud?.dispose();
  });
  const start = (player: Place, speed: number) => {
    next = SEARCH_S;
    if (!s.pedestrians || !s.surface?.roads || !s.collision || s.stage || s.keyboardOwned()) return;
    if (s.driveActive && (speed < 3 || speed > 32)) return;
    const kind = !s.driveActive || vanNext ? 'van' : 'gate';
    const post = roadside(
      s.surface.roads,
      player,
      s.driveActive,
      speed,
      kind,
      ground,
      candidate => !busy(s, candidate),
    );
    if (!post) return;
    const { x, z } = post.guard;
    const officer = s.pedestrians.addOfficer(INSPECTOR_SEED + serial++, x, z, 'inspector');
    if (!officer) return;
    hud ??= createInspectionHud(present);
    live = install(s, post, officer, serial);
    if (!live) return;
    vanNext = kind === 'gate';
    addEventListener('keydown', key);
    s.cancelInspection = () => {
      retire(START_S);
      vanNext = false;
    };
  };
  return (dt: number) => {
    if (!s.tckOn || dt <= 0 || detention) return;
    if (!live && (next -= dt) > 0) return;
    if (
      s.editor ||
      s.survey ||
      s.heliActive ||
      s.site ||
      s.impacts.kind() ||
      s.law?.detained() ||
      s.law?.stars() ||
      s.sinking?.active() ||
      s.patrolAttempt ||
      !playsRough(s.look.body) ||
      s.rides?.riding()
    ) {
      if (live) retire(INTERVAL_S);
      else next = SEARCH_S;
      return;
    }
    if (s.stage) return;
    const walk = s.driveActive ? null : s.walkerOnRoad();
    const player = s.driveActive ? s.drive?.pose() : walk;
    if (!player || walk?.swimming) {
      if (live) retire(INTERVAL_S);
      else next = SEARCH_S;
      return;
    }
    const speed = s.driveActive ? Math.abs(s.drive!.motion().travel) : 0;
    if (!live) {
      start(player, speed);
      return;
    }
    const { post, state, officer, view } = live;
    const lanes = live.withdrawn ? null : live.lanes;
    const { stop, guard, kind } = post;
    const old = state.phase;
    if (
      live.people !== s.pedestrians ||
      s.collision !== live.collision ||
      (!live.withdrawn && officer.down())
    )
      return retire(INTERVAL_S);
    live.clock += dt;
    if (!live.withdrawn) live.patrol?.flash(live.clock);
    lanes?.step(dt, player, live.approved);
    if (
      !live.demand.notice &&
      range(player, stop) > RELEASE_M &&
      (inspecting(old) || old === 'away')
    )
      return retire(live.served ? SERVED_S : INTERVAL_S);
    const { side, ahead } = local(stop, player);
    const aim = s.driveActive && kind === 'gate' ? stop : guard;
    const near =
      !lanes?.outbound.queued &&
      range(player, aim) < MEET_M &&
      Math.abs(player.y - aim.y) < 1.55 &&
      (!s.driveActive ||
        (kind === 'gate' ? Math.abs(side) <= STOP_WIDTH_M && ahead < 0 : Math.abs(side) < 2.57));
    const half = s.driveActive ? drivenSize(s).width / 2 : 0;
    const approach = s.driveActive ? offset(player, half + 0.65, 0.27) : player;
    const here = s.driveActive
      ? range(officer, approach) < 0.89
      : range(officer, player) < ON_FOOT_M;
    const moving = walk && s.previous && range(walk, s.previous) > STILL_MPS * TICK_DT;
    const still = s.driveActive
      ? speed < STILL_MPS
      : !!walk?.grounded && (old === 'waiting' || old === 'approach' || !moving);
    const age = characterAge(s.look);
    const drop = state.drop;
    const metresToDrop = drop
      ? Math.hypot(drop.x - player.x, drop.z - player.z, drop.y - player.y)
      : Infinity;
    const queued = !!lanes?.outbound.queued;
    const paused = s.keyboardOwned() || document.hidden;
    if (!paused && (!queued || !inspecting(old)))
      stepEncounter(
        state,
        {
          near,
          still,
          age,
          officerHere: here,
          presented,
          passed: !live.demand.notice && ahead > 13,
          metresToDrop,
        },
        dt,
      );
    presented = false;
    const ignored =
      !live.withdrawn &&
      live.demand.step(dt, {
        phase: state.phase,
        kind,
        queued,
        paused,
        driving: s.driveActive,
        ahead: kind === 'gate' ? ahead : local({ ...guard, yaw: stop.yaw }, player).ahead,
        side,
        height: player.y - aim.y,
        distance: range(player, aim),
      });
    if (ignored && s.law?.refuse(live)) {
      // The response now owns these actors, the vehicle and its solid.
      live = null;
      removeEventListener('keydown', key);
      hud?.hide();
      next = INTERVAL_S;
      return;
    }
    if (state.phase === 'cleared' || state.phase === 'enlisted') live.approved = true;
    if (live.withdrawn && state.phase === 'away') return retire(SERVED_S);
    if (state.phase === 'away' && !live.approved && lanes) return retire(INTERVAL_S);
    if (old !== state.phase && state.phase === 'enlisted')
      s.playerCamera.setServiceUniform('field');
    if (old === 'duty' && state.phase === 'released') s.playerCamera.setServiceUniform(null);
    if (state.phase !== old && ['card', 'cleared', 'enlisted', 'released'].includes(state.phase)) {
      s.audio.play({ sound: 'service-card', gain: 0.19 }, v =>
        tone(v, { type: 'sine', fromHz: CUE_HZ, toHz: CUE_HZ * 1.52, seconds: 0.18, gain: 0.75 }),
      );
    }
    if (state.phase === 'duty' && !state.drop) {
      if (drop) live.dropFrom = { ...drop, ...offset(drop, -1.72, 0) };
      if ((live.retry -= dt) <= 0) {
        state.drop = delivery(live.dropFrom, ground);
        live.retry = state.drop ? 0 : DROP_RETRY_S;
      }
    }
    if (state.phase === 'released') live.served = true;
    const goal =
      state.phase === 'approach' && !here
        ? approach
        : here && inspecting(state.phase) && state.phase !== 'waiting'
          ? officer
          : guard;
    if (!live.withdrawn && !lanes?.attend(dt, live.clock, officer))
      guide(officer, goal, player, state.phase, state.elapsed, dt);
    view.display(
      live.clock,
      (s.dayCycle?.state().time ?? s.params.time) !== 'day',
      state.drop,
      lanes,
    );
    live.hudIn -= dt;
    if (state.phase === old && (old === 'away' || live.hudIn > 0)) return;
    live.hudIn = 0.07;
    const target = state.drop ?? aim;
    const dir = local(player, target);
    hud!.display(
      state,
      kind,
      age,
      range(player, target),
      Math.atan2(dir.side, dir.ahead),
      s.driveActive,
      lanes?.outbound.queued
        ? 'queue'
        : lanes && live.approved && lanes.outbound.light !== 'green'
          ? 'lifting'
          : undefined,
      live.withdrawn ? null : live.demand.notice,
    );
  };
}
