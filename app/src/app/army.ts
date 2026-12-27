// A police sighting gives the squad a search destination. Only units with
// a clear view can renew that sighting or aim an attack at the player.
import { range } from '../army/armour';
import { groundPatrol } from './army-patrol';
import {
  createEngagement,
  DEPLOY_STARS,
  HEAVY_STARS,
  inRange,
  type Attack,
  type Unit,
} from '../army/engagement';
import { fly, launch, type Flight } from '../army/flight';
import { armySound } from '../audio/army-sound';
import type { Point } from '../police/route';
import { battleEffects } from '../render/army/effects';
import { createAircraft } from '../render/army/vehicles';
import { playsRough } from '../render/avatars/player-wardrobe';
import { armyWorld } from './army-world';
import type { Gunplay } from './gunplay';
import type { Session } from './session';
import { playerOnWater } from './wet';

const MIX_S = 0.09;
const NO_MOTION = { x: 0, z: 0 };

export function createArmy(s: Session, gun: Gunplay, panic: (x: number, z: number) => void) {
  const world = armyWorld(s);
  const audio = armySound(s.audio);
  const engagement = createEngagement();
  let helicopter: Flight | null = null;
  const ground = groundPatrol(s, world);
  let last: Point | null = null;
  let aircraft: ReturnType<typeof createAircraft> | null = null;
  let effects: ReturnType<typeof battleEffects> | null = null;
  let mixInS = 0;
  let knownYaw = 0;
  const eligible = () =>
    !s.patrolAttempt && !s.stage && !s.replays?.playing && playsRough(s.look.body);
  const visible = (unit: Unit, at: Point): boolean => {
    if (unit !== 'helicopter') return ground[unit].visible(at);
    return (
      !!helicopter?.searching && inRange(unit, helicopter, at) && world.airClear(helicopter, at)
    );
  };
  function sees(at: Point, stars: number) {
    return (
      stars >= DEPLOY_STARS &&
      eligible() &&
      (visible('carrier', at) ||
        visible('escort', at) ||
        (stars >= HEAVY_STARS && (visible('tank', at) || visible('helicopter', at))))
    );
  }
  function canSee(unit: Unit, p: Point) {
    if (!visible(unit, p)) return false;
    return unit === 'helicopter' || ground[unit].aligned(p);
  }
  function clear() {
    if (!last) return;
    engagement.reset();
    ground.clear();
    audio.stop();
    aircraft?.dispose();
    effects?.dispose();
    aircraft = effects = null;
    last = helicopter = null;
    mixInS = 0;
  }
  s.onDispose(clear);
  function listen(at: Point) {
    return {
      at,
      right: s.scene.activeCamera?.getWorldMatrix().m,
      inside: s.driveActive && s.drive?.chase.view === 'cockpit',
    };
  }
  function update(
    dt: number,
    stars: number,
    player: Point | null,
    known: Point | null,
    seen: boolean,
  ) {
    if (stars < DEPLOY_STARS || !player || !eligible() || s.impacts.kind()) return clear();
    const goal = known ?? last ?? { x: player.x, z: player.z };
    if (seen || !last) knownYaw = (s.driveActive ? s.drive?.pose().yaw : s.current?.yaw) ?? 0;
    last = goal;
    const detail = s.quality.get() !== 'low';
    const current = engagement.current();
    if (stars >= HEAVY_STARS) {
      if (!helicopter) {
        helicopter = launch(goal, knownYaw, world.height(goal.x, goal.z));
        aircraft = createAircraft(s.scene);
      }
      const f = helicopter;
      const roof = world.roof(f.x + f.vx, f.z + f.vz);
      fly(f, dt, goal, seen, world.height(f.x, f.z), roof ?? -Infinity);
      const target = current?.unit === 'helicopter' ? current.target : goal;
      aircraft!.update(dt, f, target.x, world.height(target.x, target.z), target.z, detail);
    } else if (helicopter) {
      aircraft!.dispose();
      aircraft = helicopter = null;
      mixInS = 0;
    }
    effects ??= battleEffects(s.scene, world.height);
    ground.update(dt, stars, { x: goal.x, z: goal.z, yaw: knownYaw }, current, detail);
    const ear = listen(player);
    if ((mixInS -= dt) <= 0) {
      audio.update(MIX_S, ground.tank.body(), helicopter, ground.nearest(player), ear);
      mixInS = MIX_S;
    }
    const pose = s.driveActive ? s.drive?.pose() : null;
    const velocity = pose
      ? { x: -Math.sin(pose.yaw) * pose.speed, z: -Math.cos(pose.yaw) * pose.speed }
      : NO_MOTION;
    const protectedNow = gun.compliant() || s.buses?.aboard() || playerOnWater(s);
    engagement.step({
      dt,
      stars,
      player: protectedNow ? null : player,
      velocity,
      canSee,
      muzzle: unit => (unit === 'helicopter' ? aircraft!.muzzle() : ground[unit].muzzle()),
      fired(shot) {
        if (shot.unit !== 'helicopter') ground[shot.unit].recoil();
        effects?.fire(shot);
        audio.fire(shot.unit, shot.origin!, ear);
        panic(shot.target.x, shot.target.z);
      },
      landed(shot, damage) {
        effects?.hit(shot);
        audio.land(shot.target, ear);
        if (damage > 0) gun.struck(damage, shot.origin!, player);
        else if (range(player, shot.target) < 12) s.playerCamera.jolt(0.126, 0.011);
      },
    });
    const shot = engagement.current();
    if (shot && !current) audio.warn(shot.unit);
    effects?.update(dt, shot);
    const dark = (s.dayCycle?.state().time ?? s.params.time) === 'night';
    effects?.search(
      dark && helicopter?.searching && visible('helicopter', goal) ? aircraft!.lamp() : null,
      goal,
    );
  }
  function state() {
    if (!last) return null;
    const shot = engagement.current();
    return {
      tank: ground.tank.state(),
      carrier: ground.carrier.state(),
      escort: ground.escort.state(),
      helicopter: helicopter
        ? { x: helicopter.x, y: helicopter.y, z: helicopter.z, searching: helicopter.searching }
        : null,
      shot: shot
        ? {
            unit: shot.unit,
            phase: shot.phase,
            leftS: shot.leftS,
            target: { x: shot.target.x, z: shot.target.z },
          }
        : null,
    };
  }
  return {
    update,
    sees,
    clear,
    state,
    armour: ground.vehicles,
    threat: (): Attack | null | undefined => (last ? engagement.current() : undefined),
  };
}
