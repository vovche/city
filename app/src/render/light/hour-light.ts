// Writes the light of one hour into the frame block.
import { airAt } from './air';
import { FRAME, writeVec4 } from './frame-block';
import { groundLight, type SkyHour } from './sky-model';

/** What stays the same all the time. */
export function writeHour(values: Float32Array, hour: SkyHour): void {
  const light = groundLight(hour);
  writeVec4(values, FRAME.sun, hour.towards, hour.night);
  writeVec4(values, FRAME.sunLight, hour.sun, 1);
  writeVec4(values, FRAME.zenith, hour.zenith, 0);
  writeVec4(values, FRAME.horizon, hour.horizon, 0);
  writeVec4(values, FRAME.halo, hour.halo, 0);
  writeVec4(values, FRAME.bounce, light.bounce, 0);
  light.ambient.forEach((c, i) => writeVec4(values, FRAME.ambient + i * 4, c, 0));
  writeAir(values, hour, 0);
}

/** What changes with the height of the eye above the ground, m. */
export function writeAir(values: Float32Array, hour: SkyHour, height: number): void {
  const { clear, haze } = airAt(hour, height);
  values[FRAME.zenith + 3] = clear;
  values[FRAME.horizon + 3] = haze;
}
