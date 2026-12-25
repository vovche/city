// Changes the hour of the pages of the town while the game runs: the light and the sky blend, the
// baked shadows are made anew in the background and take over halfway, where the sun is out.
import { isCityGraded } from '../render/classic-look';
import { HOUR_LOOKS, mixLook, smooth, sunShare, sunSwapped } from '../render/light/hour-look';
import type { SkyPicture } from '../render/light/sky-picture';
import { applyCityTime, type CityTime } from '../render/okh-art/city-time';
import type { Night } from '../render/city/night/night';
import { createDayClock, TIME_TRANSITION_S } from './day-clock';
import type { PageCity } from './page-city';
import type { Session } from './session';

export interface DayCycle {
  /** Once a frame, before the town prepares it. */
  update(dt: number): void;
  state(): { time: CityTime; share: number };
}

/** What of the game outside the pages keeps numbers of the hour. */
function applyToGame(s: Session, time: CityTime): void {
  s.params.time = time;
  // The same steps as at boot, from a clean day.
  s.lighting.setNight(false);
  s.lighting.setDay(isCityGraded(s.scene));
  applyCityTime(s.scene, s.lighting, time);
  s.zp.setTime(time);
  s.pedestrians?.setTime(time);
  s.school?.setTime(time);
}

export function createDayCycle(
  s: Session,
  { renderer }: PageCity,
  sky: SkyPicture,
  night: Night | null,
): DayCycle {
  const clock = createDayClock(s.params.time);
  let target = s.params.time;
  let from = HOUR_LOOKS[target];
  let look = from;
  /** Share of the way to `target`; 1: arrived. */
  let share = 1;
  let swapped = true;
  let sunReady: () => boolean = () => true;
  /** Share of the sky picture on screen, and at the start of this change. */
  let picture = 1;
  let pictureFrom = 1;

  return {
    update(dt) {
      // Play time only: a long stall must not eat the day or skip the transition.
      const wanted = clock.step(s.timeChoice, dt);
      if (wanted !== target) {
        target = wanted;
        from = look;
        share = 0;
        swapped = false;
        pictureFrom = picture;
        sunReady = renderer.prepareSun(HOUR_LOOKS[target].towards);
        sky.load(target, HOUR_LOOKS[target]);
      }
      if (share >= 1) return;
      const ready = sunReady();
      let next = Math.min(share + dt / TIME_TRANSITION_S, 1);
      // Wait halfway for the shadows of the new sun.
      if (!swapped && !ready && sunSwapped(next)) next = share;
      share = next;
      look = mixLook(from, HOUR_LOOKS[target], share);
      if (!swapped && sunSwapped(share)) {
        swapped = true;
        renderer.swapSun();
        sky.swap();
        applyToGame(s, target);
      }
      renderer.setHour(look);
      night?.setLook(look);
      // A change that turns back before halfway keeps its sun: the picture only returns.
      const same = from.towards.every((v, i) => v === HOUR_LOOKS[target].towards[i]);
      if (same) picture = pictureFrom + (1 - pictureFrom) * smooth(share);
      else picture = sunShare(share) * (swapped ? 1 : pictureFrom);
      sky.fade(picture);
    },
    state: () => ({ time: target, share }),
  };
}
