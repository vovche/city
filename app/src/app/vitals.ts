// Health in the running game: falls of the walker and blows hurt, none left means WASTED and a
// respawn elsewhere (city-impacts.ts), and the bar on the HUD.
import { createHealth, fallDamage, HEALTH } from '../game/health';
import { createHealthHud } from '../ui/health-hud';
import type { Session } from './session';

const HURT_TRAUMA = 0.5;
const HURT_KICK_RAD = 0.04;

export interface Vitals {
  /** A blow of a passer-by; true when it knocks the player out. */
  blow(): boolean;
  /** A blow or a shot of so many points; true when it knocks the player out. */
  hurt(points: number): boolean;
  update(dt: number): void;
  /** An empty stomach takes a little health; none left is WASTED. */
  starve(points: number): void;
  /** A hit as hard as a fall of `drop` metres. */
  impact(drop: number): void;
  heal(points: number): void;
  health(): number;
}

export function createVitals(s: Session): Vitals {
  const health = createHealth();
  const hud = createHealthHud();
  let out = false;
  s.onDispose(() => hud.dispose());
  const impact = (drop: number): void => {
    const damage = fallDamage(drop);
    if (damage <= 0 || !s.walker) return;
    s.playerCamera.jolt(HURT_TRAUMA, HURT_KICK_RAD);
    if (health.damage(damage)) knockOut();
  };
  const knockOut = (): void => {
    const { yaw } = s.walker!.get();
    s.impacts.beat({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
  };
  return {
    impact,
    starve(points) {
      if (out || !s.walker) return;
      // Only a walker falls down; behind the wheel a sliver of health stays.
      if (health.damage(s.onFoot() ? points : Math.min(points, health.value() - 1))) knockOut();
    },
    heal: health.heal,
    health: health.value,
    blow: () => health.damage(HEALTH.blow),
    hurt: points => health.damage(points),
    update(dt) {
      const kind = s.impacts.kind();
      const down = kind === 'beaten' || kind === 'train' || kind === 'drowned';
      // Up again after a WASTED: as good as new.
      if (out && !down) {
        health.reset();
        s.economy?.revive();
      }
      out = down;
      if (!down) health.update(dt);
      const fall = s.walker?.takeFall();
      if (fall && !fall.wet && s.onFoot() && !down) {
        impact(fall.drop);
      }
      hud.show(health.value() / HEALTH.max, s.walk && !s.editor);
    },
  };
}
