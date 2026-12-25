// The hour and the weather of the town as the renderer keeps them: the numbers of the frame block,
// and the light map, which is baked for one sun.
import type { HeightfieldMeta } from '../city-heightfield';
import { FRAME } from '../light/frame-block';
import { writeHour } from '../light/hour-light';
import { createLightMapBaker, type LightMapBaker } from '../light/light-map';
import type { SkyHour } from '../light/sky-model';
import { weatherAir, type WeatherAir } from '../light/weather-air';
import type { Weather } from '../../weather/state';

type LightHook = (lightMap: WebGLTexture, towards: SkyHour['towards']) => void;

export interface RendererHourOptions {
  gl: WebGL2RenderingContext;
  values: Float32Array;
  raw<T>(work: () => T): T;
  hour: SkyHour;
  heights: WebGLTexture;
  meta: HeightfieldMeta;
  lightMap: WebGLTexture;
  /** The near sun map turns with the light map. */
  onSun(towards: SkyHour['towards']): void;
}

export function createRendererHour(options: RendererHourOptions) {
  const { gl, values, raw, heights, meta, lightMap, onSun } = options;
  let hour = options.hour;
  let weather: Weather = 'clear';
  let wet = 0;
  let glow: readonly [number, number, number] = [0, 0, 0];
  let air: WeatherAir;
  let baked = hour.towards;
  let baker: LightMapBaker | null = null;
  const hooks: LightHook[] = [];

  const writeGlow = (): void => {
    for (let k = 0; k < 3; k++) values[FRAME.horizon + k] = air.hour.horizon[k]! + glow[k]!;
  };
  function write(): void {
    air = weatherAir(hour, weather);
    writeHour(values, air.hour);
    values[FRAME.halo + 3] = wet;
    values[FRAME.bounce + 3] = air.overcast;
    writeGlow();
  }
  write();

  const sameSun = (a: SkyHour['towards'], b: SkyHour['towards']): boolean =>
    a.every((v, i) => v === b[i]);
  const drop = (): void => {
    if (baker) raw(baker.dispose);
    baker = null;
  };

  return {
    get air() {
      return air;
    },
    setHour(next: SkyHour): void {
      hour = next;
      write();
    },
    setWeather(next: Weather, soaked: number): void {
      weather = next;
      wet = soaked;
      write();
    },
    setTownHaze(rgb: readonly [number, number, number]): void {
      glow = rgb;
      writeGlow();
    },
    prepareSun(towards: SkyHour['towards']): () => boolean {
      drop();
      if (sameSun(towards, baked)) return () => true;
      const wanted = (baker = raw(() => createLightMapBaker(gl, heights, meta, towards)));
      return () => wanted !== baker || wanted.done();
    },
    /** One slice of the light map that is on its way. */
    step(): void {
      if (baker && !baker.done()) raw(baker.step);
    },
    swapSun(): void {
      if (!baker?.done()) return;
      const { sun } = baker;
      raw(() => {
        baker!.copyTo(lightMap);
        for (const hook of hooks) hook(lightMap, sun);
      });
      drop();
      baked = sun;
      onSun(sun);
    },
    onLightBaked: (hook: LightHook): void => void hooks.push(hook),
    dispose: drop,
  };
}
