// The arena in the running game: it stands on the island of the roundabout, a walker who comes up to
// it is invited, and a bout takes the picture and the keys until it is over (docs/arena.md).
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { NO_ORDERS } from '../fight/fighter';
import { createHands, GUARD_KEYS, HIT_KEYS, WAY_KEYS } from '../fight/hands';
import {
  ARENA_AT,
  ARENA_SOLIDS,
  arenaSolids,
  CANVAS_HALF_M,
  fromRing,
  INVITE_M,
} from '../fight/place';
import { createArenaRecord } from '../fight/record';
import { HEROES, strippedForRing, temperOf, type Hero } from '../fight/roster';
import { createArenaBuild } from '../render/arena/arena-build';
import { createArenaFans } from '../render/arena/arena-fans';
import { parseCrowd } from '../render/avatars/crowd-data';
import { readPeopleFile } from '../render/avatars/people-assets';
import { loadClips, loadMoves } from '../render/avatars/people-motion';
import { PLAYER_BODIES } from '../render/avatars/player-wardrobe';
import type { Quality } from '../render/quality-levels';
import { createArenaHud } from '../ui/arena-hud';
import { ANYBODY, createArenaPanel, ME, type ArenaChoice } from '../ui/arena-panel';
import { pushEscapeLayer } from '../ui/escape';
import { createArenaLight, type ArenaLight } from './arena-light';
import { loadFightClips, openBout, type ArenaStand, type RunningBout } from './arena-bout';
import type { Session } from './session';

/** The arena is there while the eye is this near, and goes a little further out, m. */
const SEEN_M = 420;
const GONE_M = 480;
/** The crowd comes and goes nearer, m. */
const CROWD_M = 130;
const LEVEL_M = 2;
const ADVANCE_FPS = 30;
/** Share of the places that are taken. */
const CROWD: Record<Quality, number> = { low: 0.4, medium: 0.75, high: 1 };

export interface Arena {
  /** Once a frame of the game being played. */
  update(dt: number): void;
  /** True when the arena owns the action button. */
  prompt(hint: HTMLElement): boolean;
  /** The action key: opens the window; false when the arena is not near. */
  toggle(): boolean;
  /** For the city map. */
  pin(): { x: number; z: number } | null;
  /** The bout as it is, for the tests; null outside. */
  state(): ReturnType<RunningBout['state']> | null;
  /** Lets so many seconds of a bout pass at once; for the tests. */
  advance(seconds: number): void;
  /** Begins a bout at once; for the tests and pictures. */
  start(choice: ArenaChoice): Promise<void>;
  /** The scenario is switched off: the bout ends without a result. */
  cancel(): void;
}

export function createArena(s: Session, storage: Storage | null): Arena {
  const hands = createHands();
  const record = createArenaRecord(storage);
  let stand: ArenaStand | null = null;
  let light: ArenaLight | null = null;
  /** Grows when the arena goes: what was still loading for it is thrown away. */
  let era = 0;
  let crowdAsked = false;
  let walls: Session['collision'] = null;
  let choice: ArenaChoice = { own: HEROES[0]!.id, rival: ANYBODY, skill: 'easy' };
  let lastRival = '';
  /** The last bout was lost to them. */
  let revenge = false;
  let running: {
    stage: NonNullable<Session['stage']>;
    bout: RunningBout;
    leaveEscape: () => void;
  } | null = null;
  let loading = false;

  const grownUp = (): boolean => 'adult' in PLAYER_BODIES[s.look.body] && !!PLAYER_BODIES[s.look.body].adult; // prettier-ignore
  const obstacle = (): string | null => {
    if (s.law?.stars()) return 'Спершу розберись із патрулем.';
    if (s.orders?.target()) return 'Спершу заверши замовлення.';
    return null;
  };
  const near = (): boolean => {
    const at = s.walkerOnRoad();
    if (!stand || !at || !at.grounded || running || loading || s.stage || s.walker!.riding())
      return false;
    return (
      Math.hypot(at.x - ARENA_AT.x, at.z - ARENA_AT.z) < INVITE_M &&
      Math.abs(at.y - stand.groundY) < LEVEL_M
    );
  };

  const release = (): void => {
    if (!running) return;
    const { stage, bout, leaveEscape } = running;
    running = null;
    hands.drop();
    leaveEscape();
    bout.dispose();
    hud.show(null);
    if (s.stage === stage) s.stage = null;
    s.playerCamera.setHidden(false);
    s.setKeyboardOwner('arena', panel.isOpen);
    s.input.releaseTouch();
  };

  const over = (won: boolean, score: string): void => {
    const best = record.keep(won);
    revenge = !won;
    const rival = HEROES.find(({ id }) => id === lastRival)?.name ?? '';
    panel.result({ choice, won, score, rival, row: record.row(), record: best });
  };
  /** Whoever won last time comes out again; otherwise the one chosen, or anybody new. */
  const rivalOf = ({ own, rival }: ArenaChoice): Hero => {
    const wanted = rival === ANYBODY && revenge ? lastRival : rival;
    const others = HEROES.filter(({ id }) => id !== own && id !== lastRival);
    const drawn = others[Math.floor(Math.random() * others.length)]!;
    return HEROES.find(({ id }) => id === wanted) ?? drawn;
  };

  const start = async (next: ArenaChoice): Promise<void> => {
    choice = next;
    if (loading) return;
    if (!stand || !s.walk || obstacle()) {
      release();
      return s.setKeyboardOwner('arena', panel.isOpen);
    }
    const mine = HEROES.find(({ id }) => id === choice.own);
    const rival = rivalOf(choice);
    lastRival = rival.id;
    loading = true;
    const then = era;
    try {
      const own = mine
        ? { name: mine.name, look: mine.look }
        : { name: 'Я', look: strippedForRing(s.look) };
      s.setKeyboardOwner('arena', true);
      const bout = await openBout(
        ...[s, stand, [own, rival], temperOf(rival, choice.skill), hud] as const,
        () => (s.keyboardOwned('arena') ? NO_ORDERS : hands.take()),
        over,
      ); // prettier-ignore
      if (then !== era || (s.stage && s.stage !== running?.stage)) return bout.dispose();
      release();
      hands.drop();
      const stage = { step, skip: release };
      running = { stage, bout, leaveEscape: pushEscapeLayer(release) };
      hud.show(bout.names);
      s.emotes?.stop();
      s.stage = stage;
      s.setKeyboardOwner('arena', true);
      s.playerCamera.setHidden(true);
      s.stats?.deed('arena');
      step(0);
    } catch (error) {
      console.warn('Arena:', error);
    } finally {
      loading = false;
      if (!running) s.setKeyboardOwner('arena', panel.isOpen);
    }
  };

  function step(dt: number): void {
    if (!running) return;
    // Another place of the city or a window of the police: the bout does not go on without them.
    if (!s.onFoot() || s.impacts.kind() || s.law?.detained() || s.law?.stars()) return release();
    running.bout.step(dt);
  }

  const hud = createArenaHud({
    onWay: (way, down) => hands.way(way, down, performance.now() / 1000),
    onGuard: down => hands.guard(down),
    onHit: button => hands.hit(button),
    onLeave: release,
  });
  const panel = createArenaPanel({
    touch: () => s.touchControls.visible,
    onStart: next => void start(next),
    onOpen: () => s.setKeyboardOwner('arena', true),
    onClose(starts) {
      if (starts) return;
      release();
      s.setKeyboardOwner('arena', false);
    },
  });

  const onKey = (event: KeyboardEvent): void => {
    if (!running || panel.isOpen || s.keyboardOwned('arena')) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const down = event.type === 'keydown';
    const { code, repeat } = event;
    if (code in WAY_KEYS) hands.way(WAY_KEYS[code]!, down, performance.now() / 1000);
    else if (GUARD_KEYS.has(code)) hands.guard(down);
    else if (code in HIT_KEYS) {
      if (down && !repeat) hands.hit(HIT_KEYS[code]!);
    } else return;
    event.preventDefault();
  };
  const letGo = (): void => hands.drop();
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKey);
  addEventListener('blur', letGo);

  const setWalls = (to: Session['collision']): void => {
    if (walls === to) return;
    const { from } = ARENA_SOLIDS;
    const boxes = arenaSolids();
    boxes.forEach((_, i) => walls?.removeSolid(from + i));
    walls = to;
    boxes.forEach((box, i) => walls?.setSolid(from + i, box));
  };
  const drop = (): void => {
    if (!stand) return;
    release();
    era++;
    setWalls(null);
    stand.fans?.dispose();
    stand.build.dispose();
    light?.dispose();
    stand = null;
    crowdAsked = false;
  };
  /** The ring stands level on the highest of the ground under it. */
  const groundY = (): number => {
    const h = CANVAS_HALF_M;
    return Math.max(
      ...[[0, 0], [h, h], [-h, h], [h, -h], [-h, -h]].map(([x, z]) => {
        const at = fromRing(x!, z!);
        return s.surfaceIndex.heightAt(at.x, at.z) ?? s.collision!.heightAt(at.x, at.z);
      }),
    ); // prettier-ignore
  };
  const callCrowd = (): void => {
    if (crowdAsked) return;
    crowdAsked = true;
    const then = era;
    void (async () => {
      const [file, clips] = await Promise.all([readPeopleFile('crowd/crowd.bin'), loadClips()]);
      await loadMoves(clips);
      const data = await parseCrowd(file, MeshoptDecoder);
      // The moves of the fighters are ready when somebody wants them.
      void loadFightClips();
      if (then !== era || !stand) return;
      stand.fans = createArenaFans(s.scene, data, clips, stand.groundY, CROWD[s.quality.get()]);
    })().catch(error => console.warn('Arena crowd:', error));
  };

  s.onDispose(() => {
    drop();
    removeEventListener('keydown', onKey);
    removeEventListener('keyup', onKey);
    removeEventListener('blur', letGo);
    panel.dispose();
    hud.dispose();
  });

  return {
    update(dt) {
      const eye = s.scene.activeCamera?.globalPosition;
      const far = eye ? Math.hypot(eye.x - ARENA_AT.x, eye.z - ARENA_AT.z) : Infinity;
      if (!s.scenarios.arena || !s.collision || far > (stand ? GONE_M : SEEN_M)) {
        if (panel.isOpen) panel.close();
        return drop();
      }
      if (!stand) {
        const y = groundY();
        stand = { groundY: y, build: createArenaBuild(s.scene, y), fans: null };
        light = createArenaLight(s, y);
      }
      setWalls(s.collision);
      light?.frame(dt);
      if (far < CROWD_M) callCrowd();
      if (!running) stand.fans?.frame(dt, null);
    },
    prompt(hint) {
      if (!near()) return false;
      const text = 'G — вийти на ринг';
      if (hint.textContent !== text) hint.textContent = text;
      if (hint.style.display !== '') hint.style.display = '';
      s.touchControls.setCanEnter(true, 'arena');
      return true;
    },
    toggle() {
      if (!near() || s.keyboardOwned()) return false;
      if (choice.own === ME && !grownUp()) choice.own = HEROES[0]!.id;
      panel.menu({ choice, me: grownUp(), obstacle: obstacle(), best: record.best() });
      return true;
    },
    pin: () => (s.scenarios.arena ? fromRing(0, 0) : null),
    state: () => running?.bout.state() ?? null,
    advance(seconds) {
      for (let i = 0; i < seconds * ADVANCE_FPS && running; i++) step(1 / ADVANCE_FPS);
    },
    start,
    cancel() {
      panel.close();
      release();
    },
  };
}
