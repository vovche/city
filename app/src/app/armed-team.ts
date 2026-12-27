// One fire controller and prop pool per group, sharing the same cover,
// compliance, sound and impact rules.
import type { createPoliceSound } from '../audio/police-sound';
import { createFireControl, WEAPONS } from '../police/armed';
import { createGunProps, type Hand } from '../police/gun-props';
import type { Officer } from '../render/pedestrian-officers';
import type { GunFrame, Gunplay } from './gunplay';
import type { Session } from './session';

/** A body this wide shows partly from behind a corner, m. */
const SIDE_M = 0.45;
const AIM_AT_S = 0.6;
const HAND_UP_M = 1.3;
const CHEST_M = 1.2;

export function createArmedTeam(
  s: Session,
  sound: ReturnType<typeof createPoliceSound>,
  onShot: (x: number, z: number) => void,
  struck: Gunplay['struck'],
  shout: Gunplay['shout'],
  detail = false,
) {
  const props = createGunProps(s.scene);
  const control = createFireControl(detail ? 'inspection' : 'patrol');
  /** Officers whose baton is swinging, and for how long. */
  const swings = new Map<number, number>();
  const posed = new Set<Officer>();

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

  return {
    stop() {
      control.reset();
      props.update(Infinity);
      rest();
    },
    dispose() {
      rest();
      props.dispose();
    },
    update(
      dt: number,
      stars: number,
      officers: readonly Officer[],
      player: NonNullable<GunFrame['player']>,
      clear: GunFrame['clear'],
      compliant: boolean,
      speed: number,
    ) {
      props.update(dt);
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

      // The warning leaves time for the first shot to decode.
      if (weapon === 'pistol' && drawn.length) sound.prepare();
      const armed = officers.filter(o => drawn.includes(o.id));
      for (const event of events) {
        const officer = armed.find(o => o.id === event.id);
        if (!officer) continue;
        if (event.kind === 'warn') {
          shout(detail ? 'ТЦК та ЗСУ · Зупинись і здайся!' : '👮 «Стій! Поліція! Руки вгору!»');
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
        sound.play(
          event.weapon,
          from,
          player,
          s.scene.activeCamera?.getWorldMatrix().m,
          s.driveActive && s.drive?.chase.view === 'cockpit',
        );
        if (event.hit) {
          struck(WEAPONS[event.weapon].damage, officer, player);
          if (s.impacts.kind()) return;
        }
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
