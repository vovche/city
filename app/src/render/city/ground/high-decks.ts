// The edge map is a picture from above, so the asphalt of a high bridge lies on the ground under it and
// wears the grass there away. With `highDeckM` of a town the map also keeps how high its asphalt and
// slabs lie, and the lawn far below them does not see them. Without it all these texts are empty.
import { TOWN } from '../../../app/town';
import { EDGE_ABOVE_M } from './edge-map';

/** The levels alpha can hold, from the camera at the time the map was drawn, m. */
const LOWEST_M = -150;
const SPAN_M = 200;
/** One step of alpha: what rounding may hide where the share is small. */
const STEP = 1 / 255;

/** Alpha of the edge map: the level of what covers, times its share, so that the blur keeps it. */
export const deckLevelGlsl = (highM = TOWN.highDeckM): string =>
  highM === undefined
    ? ''
    : `
  cover.a = (cover.r + cover.g + cover.b)
    * clamp((vPlace.y + ${(EDGE_ABOVE_M - LOWEST_M).toFixed(1)}) / ${SPAN_M.toFixed(1)}, 0.0, 1.0);`;

/** Takes the edges of a deck far above `P` away from `e`; uGroundMode.z: the camera of the map, m. */
export const underDeckGlsl = (highM = TOWN.highDeckM): string =>
  highM === undefined
    ? ''
    : `
  float deck = max(e.share.a - ${STEP.toFixed(5)}, 0.0) / (e.share.r + e.share.g + e.share.b + ${STEP.toFixed(5)});
  if (deck * ${SPAN_M.toFixed(1)} + ${LOWEST_M.toFixed(1)} + uGroundMode.z > P.y + ${highM.toFixed(1)}) {
    e.share = vec4(0.0);
    e.asphalt = e.slabs = e.earth = edgeMetres(vec3(0.0)).x;
  }`;

/** A pavement this far over the ground lies on a bridge, m. */
const WALK_OVER_M = 0.45;

/**
 * No grass on the pavement of a bridge. The asphalt of a deck runs on under its pavements and hides
 * them in the edge map, so their outer half would pass for the lawn beside the slabs.
 */
export const deckWalkGlsl = (highM = TOWN.highDeckM): string =>
  highM === undefined
    ? ''
    : `
  if (vMore.y > ${WALK_OVER_M.toFixed(2)}) inside = 2.0;`;
