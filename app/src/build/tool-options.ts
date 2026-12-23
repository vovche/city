// Default picks of the placing tools: what the property panel shows before anything is chosen.
import type { ToolOptions } from './session';

/** A one-storey brick house with a red roof: what the building tool starts from. */
export const TOOL_OPTIONS: ToolOptions = {
  length: 12,
  width: 9,
  levels: 1,
  wall: 'house_brick_red',
  roof: 'roof_red',
  yaw: 0,
  fence: 'fence_wood',
  fenceHeight: 1.3,
  tree: 'oak',
};
