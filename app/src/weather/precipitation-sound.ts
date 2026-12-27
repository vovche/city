import { createAmbience, type AmbienceOutput } from '../audio/ambience';

const CABIN_GAIN = 0.45;
const CABIN_HZ = 1850;

export function createPrecipitationSound(audio: AmbienceOutput) {
  const rain = createAmbience(audio, 'rain');
  const snow = createAmbience(audio, 'snow');
  return (kind: 'rain' | 'snow' | null, inCabin = false): void => {
    const level = inCabin ? CABIN_GAIN : 1;
    const cutoff = inCabin ? CABIN_HZ : undefined;
    rain(kind === 'rain' ? level : 0, cutoff);
    snow(kind === 'snow' ? level : 0, cutoff);
  };
}
