import type { MovingBody } from '../drive/impact-geometry';
import { clearOfTraffic, releaseSpot, SEARCH_M } from '../inspection/release';
import { inspecting } from '../inspection/encounter';
import { charge, intake, type Decision } from '../inspection/intake';
import { range } from '../inspection/roadside';
import { clearLine } from '../police/sight';
import { characterAge } from '../render/avatars/character-age';
import { playsRough } from '../render/avatars/player-wardrobe';
import type { office } from '../site/intake/office';
import type { createInspectionHud } from '../ui/inspection-hud';
import { pickup } from './inspection-pickup';
import type { install } from './inspection-road';
import type { Session } from './session';
import { wetAt } from './wet';

type Post = NonNullable<ReturnType<typeof install>>;
const NOTICE_M = 4.5;
const FLOOR_GAP_M = 1.3;
const INSIDE = ['statement', 'call', 'decision'];

export function watching(s: Session, unit: Post | null) {
  const at = s.walkerOnRoad();
  if (
    !s.tckOn ||
    !s.policeOn ||
    !unit ||
    unit.withdrawn ||
    !at?.grounded ||
    at.swimming ||
    s.stage ||
    s.impacts.kind() ||
    s.law?.detained() ||
    s.law?.stars() ||
    !playsRough(s.look.body) ||
    !inspecting(unit.state.phase)
  )
    return false;
  const { officer, collision } = unit;
  return (
    !officer.down() &&
    Math.abs(at.y - officer.y) < FLOOR_GAP_M &&
    range(at, officer) < NOTICE_M &&
    clearLine(
      (x, z) => !collision.isClear(x, z, 0.12) || collision.fenced(x, z, 0.12),
      at.x,
      at.z,
      officer.x,
      officer.z,
    )
  );
}

export function takeIn(
  s: Session,
  unit: Post,
  hud: ReturnType<typeof createInspectionHud>,
  done: (choice: Decision) => void,
) {
  const street = { ...s.walker!.get() };
  const age = characterAge(s.look);
  const player = s.playerCamera;
  const clip = player.body.acting();
  s.emotes?.stop();
  player.borrow('third');
  if (clip) player.body.act(clip);
  const scene = intake(age);
  const { state } = scene;
  let room: Awaited<ReturnType<typeof office>> = null;
  let ended = false,
    settled = false,
    read = false,
    inside = false;
  const dark = document.createElement('div');
  dark.className = 'bell-intake-veil';
  document.body.append(dark);
  function cut() {
    dark.classList.remove('bell-intake-veil--cut');
    void dark.offsetWidth;
    dark.classList.add('bell-intake-veil--cut');
  }
  const transfer = pickup(s, unit, cut);
  hud.hide();
  const expired = () => ended || inside;
  const night = (s.dayCycle?.state().time ?? s.params.time) !== 'day';
  void import('../site/intake/office')
    .then(({ office }) => office(s.scene, street, night, expired))
    .then(built => {
      if (expired()) built?.dispose();
      else room = built;
    })
    .catch(() => {
      /* The timed hearing and its outcome still work offline. */
    })
    .finally(() => {
      settled = true;
    });

  function putBack() {
    const cars: MovingBody[] = [];
    const near = (body: MovingBody) => {
      cars.push(body);
    };
    s.traffic?.forEachNearbyCar(street.x, street.z, SEARCH_M + 9, near);
    s.buses?.forEachNearbyBus(street.x, street.z, SEARCH_M + 9, near);
    const wet = wetAt(s);
    const spot = releaseSpot(street, unit.post.stop.yaw, ({ x, z }, pavement) => {
      if (!s.pedestrians?.walkingSpace(x, z, pavement)) return false;
      const y = s.surfaceIndex.heightAt(x, z);
      return (
        y !== null &&
        Math.abs(street.y - y) < 1.5 &&
        !wet(x, z) &&
        !unit.collision.fenced(x, z, 0.49) &&
        unit.collision.isClear(x, z, 0.58) &&
        clearOfTraffic({ x, z }, y, cars)
      );
    });
    s.walker?.place(spot.x, spot.z, street.yaw);
    s.snapToWalker();
    s.input.setLook(street.yaw, 0);
  }
  function arrive() {
    inside = true;
    cut();
    transfer.dispose();
    unit.withdraw();
    putBack();
    player.setHidden(false);
    player.body.stop();
    if (room) {
      s.site = room.site;
      s.previous = s.current = room.site.get();
      s.city?.renderer.setPaused(true);
    } else player.setScene(null);
  }
  function dispose() {
    if (ended) return;
    ended = true;
    dark.remove();
    transfer.dispose();
    if (room && s.site === room.site) {
      s.site = null;
      s.city?.renderer.setPaused(false);
    }
    room?.dispose();
    room = null;
    player.body.cuff(false);
    player.body.stop();
    player.setHidden(false);
    player.borrow(null);
    player.cutScene();
    if (s.stage === stage) s.stage = null;
    s.intakeActive = false;
    putBack();
    hud.hide();
  }

  function step(dt: number) {
    if (ended || dt <= 0 || document.hidden || s.keyboardOwned()) return;
    if (
      age !== characterAge(s.look) ||
      s.collision !== unit.collision ||
      s.pedestrians !== unit.people
    ) {
      s.cancelInspection?.();
      return;
    }
    const before = state.phase;
    const arrived = !inside && transfer.step(before, state.elapsed, dt);
    scene.step(dt, arrived, settled, read);
    read = false;
    if (state.phase !== before) {
      if (state.phase === 'escort') {
        player.body.stop();
        player.body.cuff(true);
      }
      if (state.phase === 'statement') arrive();
      if (state.phase === 'decision') {
        player.body.cuff(false);
        player.body.act('rub_wrists');
      }
      if (state.phase === 'left') {
        if (state.decision === 'fine' && s.economy) s.economy.fine(charge(s.economy.money()));
        dispose();
        done(state.decision!);
        return;
      }
    }
    if (room && INSIDE.includes(state.phase))
      player.setScene(room.step(state.phase, state.decision, dt));
    hud.detention(state, s.economy?.money() ?? 0);
  }
  const stage = { step, skip() {} };
  s.stage = stage;
  s.intakeActive = true;
  return {
    dispose,
    acknowledge() {
      if (state.phase === 'decision' && !s.keyboardOwned()) read = true;
    },
  };
}
