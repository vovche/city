/** Distances from the building centre (m) at which the full model preloads, shows, hides, unloads. */
export interface HeroSwitchDistances {
  /** start (or keep) the lazy full-model load inside this range */
  preloadM: number;
  /** show the full model (hide the LOD) strictly inside this range */
  showFullM: number;
  /** hysteresis: a shown full model stays until this range is passed */
  hideFullM: number;
  /** dispose the full model beyond this range */
  unloadM: number;
}

export const HERO_DEFAULT_SWITCH_M: HeroSwitchDistances = {
  preloadM: 250,
  showFullM: 120,
  hideFullM: 140,
  unloadM: 400,
};
