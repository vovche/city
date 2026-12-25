// The armed side of the police in the running game: shouts, weapons in hand, strikes and shots, the
// damage they do to the player and the car, and giving up. The rules are in police/armed.ts.
import { noiseBurst, tone, type Voice } from '../audio/synth';
import { createFireControl, WEAPONS, weaponFor, type Weapon } from '../police/armed';
import { createGunProps, type Hand } from '../police/gun-props';
import { playsRough } from '../render/avatars/player-wardrobe';
import type { Officer } from '../render/pedestrian-officers';
import { createSurrenderHud } from '../ui/surrender-hud';
import type { Driving } from './driving';
import type { Session } from './session';

/** Standing this still this long counts as stopping, m/s and s. */
const STILL_MPS = 0.6;
const STILL_S = 1.5;
/** After an offence the player is not believed to have stopped, s. */
const WARY_S = 3;
/** A body this wide shows partly from behind a corner, m. */
const SIDE_M = 0.45;
const AIM_AT_S = 0.6;
const HAND_UP_M = 1.3;
const CHEST_M = 1.2;
/** Share of a shot's damage that reaches the driver through the car. */
const THROUGH_CAR = 0.5;
const CAR_DENT = 0.12;

const bang =
  (weapon: Weapon) =>
  (voice: Voice): void => {
    if (weapon === 'pistol') {
      noiseBurst(voice, { filter: 'lowpass', fromHz: 4000, toHz: 200, seconds: 0.14, gain: 0.9 });
      tone(voice, { type: 'square', fromHz: 160, toHz: 50, seconds: 0.1, gain: 0.4 });
    } else if (weapon === 'taser')
      tone(voice, { type: 'sawtooth', fromHz: 900, toHz: 700, seconds: 0.35, gain: 0.35 });
    else noiseBurst(voice, { filter: 'lowpass', fromHz: 700, toHz: 150, seconds: 0.1, gain: 0.6 });
  };

export interface GunFrame {
  dt: number;
  stars: number;
  officers: readonly Officer[];
  /** The player on the ground; null indoors and in the air. */
  player: { x: number; z: number } | null;
  clear(from: { x: number; z: number }, to: { x: number; z: number }): boolean;
}

export interface Gunplay {
  update(frame: GunFrame): void;
  /** How near the officers come before they stop to aim, m; 0 = all the way. */
  standOff(): number;
  offended(): void;
  shout(text: string): void;
  /** Nothing drawn, nothing surrendered. */
  stop(): void;
}

export function createGunplay(
  s: Session,
  driving: () => Driving,
  onShot: (x: number, z: number) => void,
): Gunplay {
  const control = createFireControl();
  const props = createGunProps(s.scene);
  let surrendered = false;
  let stillS = 0;
  let waryS = 0;
  let compliant = false;
  let last: { x: number; z: number } | null = null;
  let standOff = 0;
  let shownFor = false;
  /** Officers whose baton is swinging, and for how long. */
  const swings = new Map<number, number>();
  const posed = new Set<Officer>();

  const give = (on: boolean): void => {
    surrendered = on && !s.law?.detained();
    s.playerCamera.body.raise(surrendered && !s.driveActive);
  };
  const hud = createSurrenderHud(() => give(!surrendered));
  const onKey = (event: KeyboardEvent): void => {
    if (event.code === 'KeyY' && !event.repeat && shownFor && !s.keyboardOwned())
      give(!surrendered);
  };
  addEventListener('keydown', onKey);
  s.onDispose(() => {
    removeEventListener('keydown', onKey);
    hud.dispose();
    props.dispose();
  });

  const handOf = (officer: Officer): Hand => {
    const at = s.pedestrians?.handOf(officer.id);
    const yaw = officer.yaw;
    // Before the figure is posed: where an outstretched hand would be.
    return at
      ? { ...at, yaw }
      : {
          x: officer.x - Math.sin(yaw) * 0.5,
          y: officer.y + HAND_UP_M,
          z: officer.z - Math.cos(yaw) * 0.5,
          yaw,
        };
  };

  const rest = (): void => {
    for (const officer of posed) officer.act(null, 0);
    posed.clear();
    swings.clear();
    props.hold(null, []);
  };
  const stop = (): void => {
    control.reset();
    rest();
    if (surrendered) give(false);
    standOff = 0;
    shownFor = false;
    last = null;
    hud.show(false, false);
  };

  const struck = (damage: number, from: Officer, at: { x: number; z: number }): void => {
    const car = s.driveActive;
    s.playerCamera.jolt(0.35, 0.03);
    if (car) s.destruction?.shot((at.x + from.x) / 2, (at.z + from.z) / 2, CAR_DENT);
    else if (!surrendered) s.playerCamera.body.act('hit_body', { firm: true, speed: 1.6 });
    if (!s.vitals?.hurt(car ? damage * THROUGH_CAR : damage)) return;
    if (car) driving().eject();
    const far = Math.hypot(at.x - from.x, at.z - from.z) || 1;
    stop();
    s.impacts.beat({ x: (at.x - from.x) / far, z: (at.z - from.z) / far });
  };

  return {
    standOff: () => standOff,
    offended() {
      waryS = WARY_S;
    },
    shout: text => hud.shout(text),
    stop,
    update({ dt, stars, officers, player, clear }) {
      props.update(dt);
      hud.update(dt);
      waryS -= dt;
      // Children are never shot, hit or hurt: against a small child officers only walk up.
      if (!player || stars === 0 || !playsRough(s.look.body) || s.impacts.kind()) {
        stop();
        return;
      }
      const moved = last ? Math.hypot(player.x - last.x, player.z - last.z) : 0;
      last = { x: player.x, z: player.z };
      const speed = dt > 0 ? moved / dt : 0;
      stillS = speed < STILL_MPS && waryS <= 0 ? stillS + dt : 0;
      if (surrendered && speed >= STILL_MPS * 2) give(false);
      compliant = surrendered || stillS >= STILL_S;

      const exposure = (from: Officer): number => {
        const dx = player.x - from.x;
        const dz = player.z - from.z;
        const far = Math.hypot(dx, dz) || 1;
        const shows = [0, -SIDE_M, SIDE_M].filter(side =>
          clear(from, { x: player.x - (dz / far) * side, z: player.z + (dx / far) * side }),
        );
        return shows.length / 3;
      };
      const { weapon, drawn, events } = control.step({
        dt,
        stars,
        compliant,
        speedMps: speed,
        driving: s.driveActive,
        random: Math.random,
        officers: officers.map(o => ({
          id: o.id,
          distanceM: Math.hypot(player.x - o.x, player.z - o.z),
          exposure: exposure(o),
          down: o.down(),
        })),
      });
      const next = weaponFor(stars);
      standOff = compliant || !next ? 0 : WEAPONS[next].standOffM;
      shownFor = true;
      hud.show(true, surrendered);

      const armed = officers.filter(o => drawn.includes(o.id));
      for (const event of events) {
        const officer = armed.find(o => o.id === event.id);
        if (!officer) continue;
        if (event.kind === 'warn') {
          hud.shout('👮 «Стій! Поліція! Руки вгору!»');
          continue;
        }
        if (event.weapon === 'baton') swings.set(officer.id, 0);
        else onShot(officer.x, officer.z);
        const from = handOf(officer);
        const miss = event.hit ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random());
        props.shot(
          from,
          {
            x: player.x + miss,
            y: officer.y + CHEST_M + (event.hit ? 0 : Math.random() * 0.6),
            z: player.z + miss * 0.5,
          },
          event.weapon,
        );
        const gain = 0.6 / (1 + Math.hypot(player.x - officer.x, player.z - officer.z) / 25);
        s.audio.play({ sound: `police-${event.weapon}`, gain }, bang(event.weapon));
        if (event.hit) struck(WEAPONS[event.weapon].damage, officer, player);
      }

      // The clips: a pistol and a taser are aimed, a baton swings.
      for (const officer of armed) {
        const swing = swings.get(officer.id);
        if (weapon === 'baton') {
          if (swing === undefined) officer.act(null, 0);
          else {
            officer.act('punch', swing);
            if (swing > 1) swings.delete(officer.id);
            else swings.set(officer.id, swing + dt);
          }
        } else officer.act('point', AIM_AT_S);
        posed.add(officer);
      }
      for (const officer of posed)
        if (!armed.includes(officer)) {
          officer.act(null, 0);
          posed.delete(officer);
        }
      props.hold(weapon, armed.map(handOf));
    },
  };
}
