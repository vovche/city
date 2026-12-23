// Radius streaming for the OpenStreetMap city (Okhtyrka): which tiles should be in memory and at
// which level of detail, given the player's position. Pure: no Babylon, no network, no timers.
import type { Quality } from '../render/quality-levels';
import type { TileVariant } from '../render/world';
import type { CityMode } from './params';

export type { TileVariant };

/** One tile as the policy sees it: where it is and whether a lighter variant exists. */
export interface TileInfo {
  id: string;
  centre: readonly [number, number];
  /** a `far` GLB is published for this tile; without it the full GLB serves the far zone too */
  hasFar: boolean;
}

export interface StreamTuning {
  /** full-detail radius, m */
  nearRadius: number;
  /** far (or full, when there is no far variant) radius, m */
  farRadius: number;
  /** full tiles beyond this distance are candidates for unloading, m */
  unloadNear: number;
  /** far tiles beyond this distance are unloaded, m */
  unloadFar: number;
  /**
   * full detail is also loaded inside this radius for tiles in the cone ahead of the movement, m:
   * the tile is already near when the player reaches `nearRadius`, so driving imports no GLB
   */
  aheadRadius: number;
  /**
   * above this speed (km/h) a far→near upgrade imports a GLB into a moving frame, so it is
   * deferred until the tile is already close (see `closeNearFraction`)
   */
  fastSpeedKmh: number;
  /**
   * below this speed (km/h) the plain policy applies: details load as soon as their radius is
   * crossed. The band up to `fastSpeedKmh` behaves the same, so braking restores detail at once
   */
  slowSpeedKmh: number;
  /** while fast, a far tile is promoted only inside this fraction of `nearRadius` */
  closeNearFraction: number;
  /** loads started per tick; the caller enforces it, the planner returns the whole plan */
  maxConcurrent: number;
}

export interface LoadRequest {
  id: string;
  variant: TileVariant;
}

export interface StreamPlan {
  /** in priority order: tiles ahead of the movement first, then the nearest */
  load: LoadRequest[];
  /** farthest first */
  unload: string[];
}

/**
 * The hysteresis is 500 m for
 * full tiles, 1000 m for far tiles, and `AHEAD_HOLD_M` past the ahead cone for full tiles there.
 * Above 45 km/h a loaded far tile is promoted only inside 0.35 of `nearRadius` (≈490 m); at
 * 20 km/h and below the old radii apply in full.
 */
export const DEFAULT_TUNING: StreamTuning = {
  nearRadius: 1400,
  farRadius: 4200,
  unloadNear: 1900,
  unloadFar: 5200,
  aheadRadius: 2600,
  fastSpeedKmh: 45,
  slowSpeedKmh: 20,
  closeNearFraction: 0.35,
  maxConcurrent: 2,
};

/** Ground-plane streaming focus for a free (fly) camera: the camera, not the parked walker. */
export function streamFocusXZ(camera: { x: number; z: number }): { x: number; z: number } {
  return { x: camera.x, z: camera.z };
}

/** One streaming check per this many milliseconds. */
export const DEFAULT_TICK_MS = 750;

/** Below this speed the movement direction is noise; the plan falls back to plain distance. */
const MIN_SPEED_MPS = 0.5;

/** Cosine of the ahead cone's half-angle (≈ 69°): narrower would lose tiles on turns. */
const AHEAD_MIN_COS = 0.35;

/**
 * A loaded full tile is kept this far past `aheadRadius` (m) before it may downshift to `far`.
 * A prefetched tile is still around 2.6 km out when the player brakes, so plain `unloadNear`
 * would replace it on the next tick and import a GLB right after the stop.
 */
export const AHEAD_HOLD_M = 400;

/** Minimum hysteresis between coherent radii after a cap, m. */
export const CAP_SLACK_M = 300;
/** Extra room past the view distance before far tiles unload under a cap, m. */
export const UNLOAD_FAR_SLACK_M = 1000;

/**
 * `?radius=near,far,unloadNear,unloadFar[,ahead]` in metres. Anything that is not four positive
 * numbers in a coherent order is ignored and the defaults are used. Custom values only need the
 * order (near < far, near < unloadNear, unloadNear < unloadFar, far < unloadFar) so QA can shrink
 * the radii for a quick test; the shipped defaults keep the required 300 m hysteresis. The
 * optional fifth `ahead` keeps the four radii; it is ignored (the default is used) unless it is a
 * positive number beyond `nearRadius`, because a cone narrower than the near zone makes no sense.
 */
export function parseRadius(text: string | null | undefined): StreamTuning {
  return parseRadiusOverride(text) ?? { ...DEFAULT_TUNING };
}

export function parseRadiusOverride(text: string | null | undefined): StreamTuning | null {
  if (!text) return null;
  const parts = text.split(',').map(part => Number(part.trim()));
  if (parts.length !== 4 && parts.length !== 5) return null;
  const four = parts.slice(0, 4);
  if (four.some(value => !Number.isFinite(value) || value <= 0)) return null;
  const [nearRadius, farRadius, unloadNear, unloadFar] = four as [number, number, number, number];
  const coherent =
    nearRadius < farRadius &&
    nearRadius < unloadNear &&
    farRadius < unloadFar &&
    unloadNear < unloadFar;
  if (!coherent) return null;
  const ahead = parts[4];
  return {
    nearRadius,
    farRadius,
    unloadNear,
    unloadFar,
    aheadRadius:
      ahead !== undefined && Number.isFinite(ahead) && ahead > nearRadius
        ? ahead
        : DEFAULT_TUNING.aheadRadius,
    fastSpeedKmh: DEFAULT_TUNING.fastSpeedKmh,
    slowSpeedKmh: DEFAULT_TUNING.slowSpeedKmh,
    closeNearFraction: DEFAULT_TUNING.closeNearFraction,
    maxConcurrent: DEFAULT_TUNING.maxConcurrent,
  };
}

/**
 * Caps a tuning to a view distance (the quality level's city fog end): tiles whose centres sit
 * beyond it are culled by outdoor visibility anyway, so streaming them in only costs imports
 * and memory. The near radius stays (full detail inside it is always drawn); the far radius,
 * the ahead cone and the far unload hysteresis shrink to the view distance, keeping the
 * coherent order `near < far`, `near < unloadNear`, `far < unloadFar`, `unloadNear < unloadFar`.
 * An infinite view distance returns the tuning unchanged.
 */
export function capTuningToViewDistance(tuning: StreamTuning, viewDistanceM: number): StreamTuning {
  const view = Math.max(viewDistanceM, tuning.nearRadius + CAP_SLACK_M);
  const farRadius = Math.min(tuning.farRadius, view);
  const unloadFar = Math.max(
    Math.min(tuning.unloadFar, view + UNLOAD_FAR_SLACK_M),
    tuning.unloadNear + CAP_SLACK_M,
    farRadius + CAP_SLACK_M,
  );
  const aheadRadius = Math.max(tuning.nearRadius, Math.min(tuning.aheadRadius, view));
  return { ...tuning, farRadius, unloadFar, aheadRadius };
}

/** Full detail reaches this far around the city editor's camera target, m. */
export const EDITOR_NEAR_M = 450;

/**
 * Tuning for the city editor (`/build`). The camera looks at the ground from above and the
 * operator works within a few hundred metres; the player's 1400 m near zone would import some
 * ninety full tiles after every jump of the camera, one long stall each, for detail nobody
 * inspects from up there. Beyond the editor's near zone the far tiles stay, as in the game.
 * A custom `?radius=` with an even smaller near radius is kept.
 */
export function editorTuning(base: StreamTuning): StreamTuning {
  const nearRadius = Math.min(base.nearRadius, EDITOR_NEAR_M);
  return {
    ...base,
    nearRadius,
    unloadNear: Math.max(nearRadius + CAP_SLACK_M, Math.min(base.unloadNear, nearRadius + 450)),
    aheadRadius: nearRadius,
  };
}

const HIGH_NEAR_M = 2200;
const NEAR_HYSTERESIS_M = DEFAULT_TUNING.unloadNear - DEFAULT_TUNING.nearRadius;

/** Recompute from the original URL on each quality switch, including explicit default radii. */
export function cityStreamTuning(
  params: { radius: StreamTuning; customRadius: boolean; mode: CityMode },
  quality: Quality,
  viewDistanceM: number,
): StreamTuning {
  let base = params.radius;
  if (params.mode === 'build') base = editorTuning(base);
  else if (quality === 'high' && !params.customRadius) {
    base = { ...base, nearRadius: HIGH_NEAR_M, unloadNear: HIGH_NEAR_M + NEAR_HYSTERESIS_M };
  }
  return capTuningToViewDistance(base, viewDistanceM);
}

/** The variant a tile at `distance` wants, or null when it is outside every streaming zone. */
function desiredVariant(
  tile: TileInfo,
  distance: number,
  inCone: boolean,
  tuning: StreamTuning,
): TileVariant | null {
  if (distance <= tuning.nearRadius) return 'near';
  // Prefetching the cone at full detail keeps the later crossing of nearRadius import-free.
  if (inCone) return 'near';
  if (distance <= tuning.farRadius) return tile.hasFar ? 'far' : 'near';
  return null;
}

/**
 * The radius inside which a loaded far tile may be promoted to near. While fast the promotion
 * would import a GLB into a moving frame, so it waits until the tile is close enough to be on
 * screen anyway (`closeNearFraction` of `nearRadius`); at that range the extra detail is visible.
 * Between `slowSpeedKmh` and `fastSpeedKmh` the plain policy is back without any latch, so
 * braking restores detail on the next tick. Below `slowSpeedKmh` nothing is deferred even if the
 * two bands were configured inverted: a slow drive always upgrades.
 */
function nearUpgradeRadius(tuning: StreamTuning, speedKmh: number): number {
  if (speedKmh <= tuning.slowSpeedKmh) return Number.POSITIVE_INFINITY;
  if (speedKmh > tuning.fastSpeedKmh) return tuning.nearRadius * tuning.closeNearFraction;
  return Number.POSITIVE_INFINITY;
}

/**
 * Plans one streaming step. Hysteresis is explicit: a variant is dropped only past its unload
 * radius, so jitter around a load radius does not load/unload the same tile. A tile without a
 * `far` GLB keeps its full mesh until `unloadFar` (unloading it at `unloadNear` would immediately
 * reload the very same full GLB). A loaded full tile is kept `AHEAD_HOLD_M` past `aheadRadius`
 * regardless of direction, so a prefetched tile survives a stop or a turn without a new import.
 * A loaded far tile is promoted to near (`distance <= nearUpgradeRadius`) only where the import is
 * cheap: close by, or while the player is slow. A tile that is not in memory is unaffected and
 * starts at the variant its distance wants.
 */
export function planStreaming(input: {
  tiles: readonly TileInfo[];
  loaded: ReadonlyMap<string, TileVariant>;
  position: { x: number; z: number };
  /** metres per second; only its direction is used, to load tiles in front of the player first */
  velocity?: { x: number; z: number };
  tuning: StreamTuning;
}): StreamPlan {
  const { tiles, loaded, position, tuning } = input;
  const speed = input.velocity ? Math.hypot(input.velocity.x, input.velocity.z) : 0;
  const heading =
    speed > MIN_SPEED_MPS ? { x: input.velocity!.x / speed, z: input.velocity!.z / speed } : null;
  const nearUnload = Math.max(tuning.unloadNear, tuning.aheadRadius + AHEAD_HOLD_M);
  const upgradeRadius = nearUpgradeRadius(tuning, speed * 3.6);

  const unload: { id: string; distance: number }[] = [];
  const load: { id: string; variant: TileVariant; distance: number; ahead: boolean }[] = [];

  for (const tile of tiles) {
    const dx = tile.centre[0] - position.x;
    const dz = tile.centre[1] - position.z;
    const distance = Math.hypot(dx, dz);
    // Cosine between the heading and the direction to the tile; 0 when stopped or on top of it.
    const forward =
      heading !== null && distance > 0 ? (heading.x * dx + heading.z * dz) / distance : 0;
    const inCone = forward > AHEAD_MIN_COS && distance <= tuning.aheadRadius;
    const current = loaded.get(tile.id);
    const desired = desiredVariant(tile, distance, inCone, tuning);

    let drop = false;
    if (current === 'near') {
      if (desired === null) drop = distance > (tile.hasFar ? nearUnload : tuning.unloadFar);
      // Downshifting near→far waits for the ahead hold radius; inside the hysteresis band the
      // tile keeps its full variant.
      else if (desired === 'far') drop = distance > nearUnload;
    } else if (current === 'far') {
      if (desired === null) drop = distance > tuning.unloadFar;
      else if (desired === 'near') drop = distance <= upgradeRadius;
    }
    if (drop) unload.push({ id: tile.id, distance });

    if (desired !== null && (current === undefined || drop)) {
      load.push({ id: tile.id, variant: desired, distance, ahead: forward > 0 });
    }
  }

  load.sort(
    (a, b) =>
      Number(b.ahead) - Number(a.ahead) ||
      a.distance - b.distance ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  unload.sort((a, b) => b.distance - a.distance || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  return {
    load: load.map(({ id, variant }) => ({ id, variant })),
    unload: unload.map(({ id }) => id),
  };
}
