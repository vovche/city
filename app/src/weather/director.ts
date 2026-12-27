// Runs the weather of the game: the choice of the player, the random changes, the slow wetting of
// the ground, and what shows and sounds of it.
import { seasonNow } from '../season/state';
import { createSnowMesh } from './snow-mesh';
import { Scene } from '@babylonjs/core/scene';
import { roadHoles } from '../app/road-rules';
import type { Session } from '../app/session';
import type { CityRenderer } from '../render/city/city-renderer';
import { createPuddleDecals } from './puddle-decals';
import { createRainMesh } from './rain-mesh';
import { createPrecipitationSound } from './precipitation-sound';
import { WEATHERS, weatherNow, type Weather } from './state';

const WET: Readonly<Record<Weather, number>> = { clear: 0, rain: 1, fog: 0.15 };
/** Per second: the ground soaks in seconds and dries in half a minute. */
const WETTING_PER_S = 0.15;
const DRYING_PER_S = 0.03;
const RANDOM_MIN_S = 120;
const RANDOM_MAX_S = 300;
/** The renderer is told when the wetness has moved this far. */
const WET_STEP = 0.02;
const DROPS = { low: 500, medium: 1400, high: 2600 } as const;
/** Flakes are small and slow: more of them than drops. */
const FLAKES_PER_DROP = 2;
const PUDDLE_REACH_M = { low: 24, medium: 40, high: 45 } as const;
/** Brightness of drops and water by the hour. */
const LIGHT = { day: 1, dusk: 0.6, night: 0.25 } as const;
/** Per second: it follows a change of the hour. */
const LIGHT_PER_S = 0.25;
/** Fog of the classic renderer: density (graded) and end of the view (low), per weather. */
const CLASSIC_FOG = { rain: { density: 0.006, end: 260 }, fog: { density: 0.025, end: 80 } };

export function createWeatherDirector(s: Session) {
  weatherNow.choice = s.params.weather;
  let started = false;
  let time = 0;
  let untilChange = 0;
  const playPrecipitation = createPrecipitationSound(s.audio);
  let light: number = LIGHT[s.params.time];
  let told: { renderer: CityRenderer; kind: Weather; wet: number } | null = null;
  let classic: { start: number; end: number } | null = null;
  const level = s.quality.get();
  const rain = createRainMesh(s.scene, DROPS[level]);
  const snow = createSnowMesh(s.scene, DROPS[level] * FLAKES_PER_DROP);
  const puddles = createPuddleDecals(s.scene, s.surfaceIndex, PUDDLE_REACH_M[level], () =>
    s.surface ? roadHoles(s) : null,
  );
  s.onDispose(() => {
    playPrecipitation(null);
    rain.dispose();
    snow.dispose();
    puddles.dispose();
    Object.assign(weatherNow, { choice: 'clear', kind: 'clear', wet: 0 });
  });

  const pick = (dt: number): Weather => {
    if (weatherNow.choice !== 'random') {
      untilChange = 0;
      return weatherNow.choice;
    }
    untilChange -= dt;
    if (untilChange > 0) return weatherNow.kind;
    untilChange = RANDOM_MIN_S + Math.random() * (RANDOM_MAX_S - RANDOM_MIN_S);
    const others = WEATHERS.filter(kind => kind !== weatherNow.kind);
    return others[Math.floor(Math.random() * others.length)]!;
  };

  const fogClassic = (kind: Weather): void => {
    const { scene } = s;
    if (kind === 'clear') {
      if (classic) Object.assign(scene, { fogStart: classic.start, fogEnd: classic.end });
      classic = null;
      return;
    }
    classic ??= { start: scene.fogStart, end: scene.fogEnd };
    const fog = CLASSIC_FOG[kind];
    if (scene.fogMode === Scene.FOGMODE_LINEAR) {
      scene.fogStart = fog.end * 0.1;
      scene.fogEnd = fog.end;
    } else scene.fogDensity = Math.max(scene.fogDensity, fog.density);
  };

  return {
    update(dt: number): void {
      if (s.editor) return;
      time += dt;
      weatherNow.kind = pick(dt);
      // In winter the same precipitation is snow, and nothing gets wet.
      const winter = seasonNow.winter;
      const target = winter ? 0 : WET[weatherNow.kind];
      const step = (target > weatherNow.wet ? WETTING_PER_S : DRYING_PER_S) * dt;
      weatherNow.wet =
        !started || winter
          ? target
          : weatherNow.wet + Math.min(Math.max(target - weatherNow.wet, -step), step);
      started = true;
      const { kind, wet } = weatherNow;

      const renderer = s.city?.renderer;
      if (!renderer) fogClassic(kind);
      else if (
        told?.renderer !== renderer ||
        told.kind !== kind ||
        Math.abs(told.wet - wet) >= WET_STEP ||
        (wet === target && told.wet !== wet)
      ) {
        renderer.setWeather(kind, wet);
        told = { renderer, kind, wet };
      }

      const outside = s.site === null;
      const precipitation = kind === 'rain' && outside ? (winter ? 'snow' : 'rain') : null;
      const wanted = LIGHT[s.params.time];
      light += Math.min(Math.max(wanted - light, -LIGHT_PER_S * dt), LIGHT_PER_S * dt);
      rain.update(precipitation === 'rain', time, light);
      snow.update(precipitation === 'snow', time, light);
      playPrecipitation(precipitation, s.driveActive || s.heliActive);
      const eye = s.scene.activeCamera?.globalPosition;
      const player = s.driveActive && s.drive ? s.drive.pose() : eye;
      // Dry potholes show in any weather, under snow only those of the asphalt.
      if (renderer?.roadSpots) renderer.roadSpots.raining = precipitation === 'rain';
      puddles.update(
        outside && player ? player : null,
        dt,
        wet,
        light,
        winter,
        renderer?.roadSpots,
      );
    },
  };
}
