// Who walks the player: the city walker, or the walker of the site the player is inside.
import type { PlayerInput } from '../game/state';
import type { WalkSite } from '../site/walk-site';
import type { Session } from './session';

/** Once a frame: out of a site onto the street, or from the street into one. */
export function handOver(s: Session, input: PlayerInput | null, dt: number): void {
  // A calm site has its own picture: flying off must give it back.
  if (s.site?.calm && (!s.walk || s.heliActive)) leaveSite(s);
  if (s.site && s.current) {
    const street = s.site.exit(s.current);
    if (!street) return;
    s.site = null;
    s.walker?.place(street.x, street.z, street.yaw);
    s.snapToWalker();
    s.input.setLook(street.yaw, s.input.getLook().pitch);
    s.playerCamera.update(s.previous!, s.current, 1, s.pitch, street.yaw);
    return;
  }
  if (!s.onFoot() || s.walker?.aloft() || !s.current || s.impacts.kind() || s.law?.detained()) {
    s.cathedral?.threshold.cancel();
    return;
  }
  const ready = s.cathedral?.threshold.ready(s.current, input, dt);
  if (!ready && s.cathedral?.threshold.busy()) {
    if (!s.cathedral.loaded) s.cathedral.load();
    return;
  }
  const sites: (WalkSite | null)[] = [
    s.school,
    ready ? s.cathedral : null,
    s.lyceum,
    s.station,
    s.cinema,
    s.planetarium,
  ];
  for (const site of sites) {
    // Once the gesture has begun, releasing forward need not interrupt it.
    const push = site === s.cathedral && input ? { ...input, forward: 1 } : input;
    if (!site?.tryEnter(s.current, push)) continue;
    s.site = site;
    s.previous = s.current = site.get();
    s.input.setLook(s.current!.yaw, 0);
    return;
  }
}

/** Puts the city walker back on the street at once, before a jump elsewhere. */
export function leaveSite(s: Session): void {
  s.cathedral?.threshold.cancel();
  if (!s.site) return;
  const street = s.site.leave();
  s.site = null;
  s.walker?.place(street.x, street.z, street.yaw);
  s.snapToWalker();
}
