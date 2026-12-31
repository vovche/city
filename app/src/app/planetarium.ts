// The planetarium's ties to the running game: the date of its sky, the view and the player's body.
import type { CityCollision } from '../drive/city-collision';
import { seasonNow } from '../season/state';
import { createPlanetariumSite } from '../site/planetarium/site';
import { skyInstant } from '../sky/sky-time';
import { createSkyCaption } from '../ui/sky-caption';
import type { Session } from './session';

/** A move onto the seat reads as a step for a moment; the pose comes after it, ms. */
const SETTLE_MS = 250;
/** How often the date is looked at again, ms. */
const DATE_CHECK_MS = 1000;

export function createPlanetarium(s: Session, collision: CityCollision): void {
  const time = () => s.dayCycle?.state().time ?? s.params.time;
  let settle: ReturnType<typeof setTimeout> | undefined;
  let instant = new Date(0);
  let askedAt = -Infinity;
  const caption = createSkyCaption();
  const planetarium = createPlanetariumSite({
    scene: s.scene,
    groundAt: (x, z) => collision.heightAt(x, z),
    isActive: () => s.site !== null && s.site === s.planetarium,
    quality: () => s.quality.get(),
    setTownPaused: paused => s.city?.renderer.setPaused(paused),
    setCameraClip: clip => s.playerCamera.setClip(clip),
    instant() {
      if (performance.now() - askedAt > DATE_CHECK_MS) {
        askedAt = performance.now();
        instant = skyInstant(seasonNow.choice, new Date(), s.params.date);
      }
      return instant;
    },
    night: () => time() === 'night',
    evening: () => time() !== 'day',
    covered: () => s.keyboardOwned() || !!s.replays?.playing,
    pose(on) {
      clearTimeout(settle);
      s.emotes?.stop();
      s.playerCamera.body.stop();
      // From behind one would see mostly the back of the seat.
      s.playerCamera.borrow(on ? 'first' : null);
      if (on)
        settle = setTimeout(() => s.playerCamera.body.act('sit_bench', { hold: true }), SETTLE_MS);
    },
    look: (yaw, pitch) => s.input.setLook(yaw, pitch),
    caption: value => caption.show(value, s.touchControls.visible),
  });
  s.planetarium = planetarium;
  s.onDispose(() => {
    clearTimeout(settle);
    planetarium.dispose();
    caption.dispose();
    if (s.planetarium === planetarium) s.planetarium = null;
  });
}
