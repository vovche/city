// Where a direction marker stands on the screen, and which of many places get one. Pure.

export interface Screen {
  width: number;
  height: number;
  /** Vertical field of view, rad. */
  fov: number;
}

/** A target in the camera's own axes, m: right of the view, above it, ahead of the lens. */
export interface Seen {
  side: number;
  up: number;
  ahead: number;
}

export interface Placed {
  x: number;
  y: number;
  /** The target is out of view: the marker waits at the edge and points. */
  edge: boolean;
  /** Where the arrow points, rad clockwise from up. */
  angle: number;
}

/** The part of the screen markers may use; the HUD keeps the rest, px. */
export const MARGIN = { side: 64, top: 112, bottom: 150 } as const;

export function placeMarker(seen: Seen, screen: Screen): Placed {
  const { width, height } = screen;
  const left = MARGIN.side;
  const right = width - MARGIN.side;
  const top = MARGIN.top;
  const bottom = height - MARGIN.bottom;
  if (seen.ahead > 0.1) {
    const half = Math.tan(screen.fov / 2) * seen.ahead;
    const x = (width / 2) * (1 + seen.side / (half * (width / height)));
    const y = (height / 2) * (1 - seen.up / half);
    if (x >= left && x <= right && y >= top && y <= bottom)
      return { x, y, edge: false, angle: Math.PI };
  }
  // Compass, not projection: ahead is the top edge and behind is the bottom one.
  const angle = Math.atan2(seen.side, seen.ahead);
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const cx = width / 2;
  const cy = (top + bottom) / 2;
  const reach = Math.min(
    (right - cx) / Math.max(1e-6, Math.abs(dx)),
    (bottom - cy) / Math.max(1e-6, Math.abs(dy)),
  );
  const x = cx + dx * reach;
  return { x, y: clearOfPanels(x, cy + dy * reach, screen), edge: true, angle };
}

/** The HUD's panels: health and money top-left, speed and the map bottom-right, px. */
const PANELS = { left: { width: 360, height: 270 }, right: { width: 330, height: 330 } } as const;

/** Slides a marker at the edge out from under a panel. */
function clearOfPanels(x: number, y: number, { width, height }: Screen): number {
  if (x < PANELS.left.width && y < PANELS.left.height) return PANELS.left.height;
  const { right } = PANELS;
  if (x > width - right.width && y > height - right.height) return height - right.height;
  return y;
}

/** Two markers closer than this cover each other, px. */
export const GAP = { x: 108, y: 46 } as const;

/**
 * Moves later markers off earlier ones: along the edge they stand on, or upwards when in view.
 * The list is in order of importance.
 */
export function spread<T extends Placed>(markers: readonly T[], screen: Screen): T[] {
  const done: T[] = [];
  for (const marker of markers) {
    const onSide =
      marker.edge && (marker.x <= MARGIN.side + 1 || marker.x >= screen.width - MARGIN.side - 1);
    let { x, y } = marker;
    for (let step = 1; step <= markers.length * 2; step++) {
      if (!done.some(o => Math.abs(o.x - x) < GAP.x && Math.abs(o.y - y) < GAP.y)) break;
      // Alternately further to one side and to the other.
      const far = Math.ceil(step / 2) * (step % 2 ? 1 : -1);
      if (onSide) y = marker.y + far * GAP.y;
      else if (marker.edge) x = marker.x + far * GAP.x;
      else y = marker.y - step * GAP.y;
    }
    done.push({ ...marker, x, y });
  }
  return done;
}

/** The nearest of the places within `withinM` of the player; null when there is none. */
export function nearest<T extends { x: number; z: number }>(
  places: readonly T[],
  from: { x: number; z: number },
  withinM = Infinity,
): T | null {
  let best: T | null = null;
  let bestM = withinM;
  for (const place of places) {
    const far = Math.hypot(place.x - from.x, place.z - from.z);
    if (far <= bestM) [best, bestM] = [place, far];
  }
  return best;
}
