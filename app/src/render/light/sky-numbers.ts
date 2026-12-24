// Written by tools/sky/pack-sky.py from panoramas of the sky: do not edit.
import type { Rgb } from './sky-model';

export interface SkyNumbers {
  /** Towards the sun or the moon: east, up, south. */
  towards: Rgb;
  /** Mean colours of the picture for `skyAt`, exposed. */
  zenith: Rgb;
  horizon: Rgb;
  halo: Rgb;
  /** Light of the sky by direction of a matte surface, nine parts, exposed. */
  ambient: readonly Rgb[];
}

export const DAY_NUMBERS: SkyNumbers = {
  towards: [0.5803, 0.6691, 0.4642],
  zenith: [0.2458, 0.427, 0.6807],
  horizon: [0.588, 0.8224, 1.11],
  halo: [4.773, 4.546, 4],
  ambient: [
    [0.2798, 0.3157, 0.4155],
    [0.2968, 0.3307, 0.4331],
    [0.08253, 0.09528, 0.1194],
    [0.1035, 0.1252, 0.1663],
    [0.08953, 0.1069, 0.1443],
    [0.07563, 0.08386, 0.104],
    [-0.003332, -0.003855, -0.005774],
    [0.05615, 0.06342, 0.08129],
    [-0.02035, -0.01639, -0.0124],
  ],
};
export const DUSK_NUMBERS: SkyNumbers = {
  towards: [-0.9182, 0.1392, -0.371],
  zenith: [0.3264, 0.4495, 0.6447],
  horizon: [0.4652, 0.4388, 0.4387],
  halo: [1.944, 1.128, 0.3889],
  ambient: [
    [0.2122, 0.2426, 0.2954],
    [0.1746, 0.2169, 0.2864],
    [-0.01801, -0.01502, -0.01329],
    [-0.1241, -0.0972, -0.06215],
    [-0.0908, -0.08242, -0.0633],
    [-0.01606, -0.01716, -0.01725],
    [-0.0096, -0.008881, -0.008516],
    [0.03031, 0.03101, 0.03361],
    [0.04916, 0.04108, 0.02871],
  ],
};
export const NIGHT_NUMBERS: SkyNumbers = {
  towards: [0.7018, 0.4384, 0.5615],
  zenith: [0.01111, 0.02159, 0.05569],
  horizon: [0.02918, 0.04983, 0.09961],
  halo: [0.4104, 0.5863, 0.8794],
  ambient: [
    [0.06471, 0.09468, 0.1554],
    [0.0471, 0.07059, 0.1215],
    [0.02151, 0.03057, 0.04652],
    [0.02772, 0.03819, 0.05594],
    [0.01456, 0.02074, 0.03127],
    [0.009727, 0.0151, 0.02569],
    [0.002417, 0.003268, 0.00476],
    [0.0223, 0.03117, 0.04734],
    [0.01393, 0.0193, 0.02776],
  ],
};
