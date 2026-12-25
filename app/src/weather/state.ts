// The weather of the moment, shared by whoever draws, sounds or drives. Written by the director
// (director.ts); everything here is safe to read in unit tests.

export const WEATHERS = ['clear', 'rain', 'fog'] as const;
export type Weather = (typeof WEATHERS)[number];
/** `random` changes the weather by itself. */
export const WEATHER_CHOICES = [...WEATHERS, 'random'] as const;
export type WeatherChoice = (typeof WEATHER_CHOICES)[number];

export const parseWeather = (value: unknown): WeatherChoice | null =>
  WEATHER_CHOICES.includes(value as WeatherChoice) ? (value as WeatherChoice) : null;

export const weatherNow = {
  choice: 'clear' as WeatherChoice,
  kind: 'clear' as Weather,
  /** 0 dry … 1 soaked: the ground gets wet and dries slowly. */
  wet: 0,
};
