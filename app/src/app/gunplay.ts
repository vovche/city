// The armed side of the police in the running game: shouts, weapons in hand, strikes and shots, the
// damage they do to the player and the car, and giving up. The rules are in police/armed.ts.
import { createPoliceSound } from '../audio/police-sound';
import { WEAPONS, weaponFor } from '../police/armed';
import { createArmedTeam } from './armed-team';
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
/** Share of a shot's damage that reaches the driver through the car. */
const THROUGH_CAR = 0.5;
const CAR_DENT = 0.12;

export interface GunFrame {
  dt: number;
  stars: number;
  officers: readonly Officer[];
  detail?: readonly Officer[];
  /** The player on the ground; null indoors and in the air. */
  player: { x: number; z: number } | null;
  clear(from: { x: number; z: number }, to: { x: number; z: number }): boolean;
}

export interface Gunplay {
  surrendered(): boolean;
  compliant(): boolean;
  struck(damage: number, from: { x: number; z: number }, at: { x: number; z: number }): void;
  update(frame: GunFrame): void;
  /** How near the officers come before they stop to aim, m; 0 = all the way. */
  standOff(): number;
  offended(): void;
  shout(text: string): void;
  /** Nothing drawn, nothing surrendered. */
  stop(): void;
  clearDetail(): void;
}

export function createGunplay(
  s: Session,
  driving: () => Driving,
  onShot: (x: number, z: number) => void,
): Gunplay {
  const sound = createPoliceSound(s.audio);
  let surrendered = false;
  let stillS = 0;
  let waryS = 0;
  let compliant = false;
  let last: { x: number; z: number } | null = null;
  let standOff = 0;
  let shownFor = false;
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
    patrol.dispose();
    clearDetail();
  });

  const stop = (): void => {
    patrol.stop();
    clearDetail();
    if (surrendered) give(false);
    standOff = 0;
    shownFor = false;
    compliant = false;
    stillS = 0;
    last = null;
    hud.show(false, false);
  };

  const struck = (
    damage: number,
    from: { x: number; z: number },
    at: { x: number; z: number },
  ): void => {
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

  const shout = (text: string) => hud.shout(text);
  const patrol = createArmedTeam(s, sound, onShot, struck, shout);
  let crew: ReturnType<typeof createArmedTeam> | null = null;
  const clearDetail = () => {
    crew?.dispose();
    crew = null;
  };
  return {
    clearDetail,
    surrendered: () => surrendered,
    compliant: () => compliant || surrendered,
    struck,
    standOff: () => standOff,
    offended() {
      waryS = WARY_S;
    },
    shout,
    stop,
    update({ dt, stars, officers, player, clear, detail }) {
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
      if (surrendered && !s.driveActive && speed >= STILL_MPS * 2) give(false);
      compliant = surrendered || stillS >= STILL_S;

      const next = weaponFor(stars);
      standOff = compliant || !next ? 0 : WEAPONS[next].standOffM;
      shownFor = true;
      hud.show(true, surrendered, s.driveActive);
      patrol.update(dt, stars, officers, player, clear, compliant, speed);
      if (detail?.length && !s.impacts.kind()) {
        crew ??= createArmedTeam(s, sound, onShot, struck, shout, true);
        crew.update(dt, stars, detail, player, clear, compliant, speed);
      } else clearDetail();
    },
  };
}
