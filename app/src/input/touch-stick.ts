// Shared touch-stick geometry: the one place that decides how far a thumb can travel, how big
// the drawn stick is, and where a touch may not start. player-input (logic) and the touch pad
// (looks) both read these numbers so the knob can never disagree with the deflection again
// (previously: 45 px of visual travel against 90 px of logical travel).
import { FLY_STICK_DEAD_ZONE } from '../camera/fly-touch';

/** Thumb travel from stick centre to full deflection, px. 52 px keeps the knob on the ring. */
export const STICK_TRAVEL_PX = 52;
/** Drawn stick base diameter, px: travel + knob radius on every side, so the knob never leaves it. */
export const STICK_BASE_DIAMETER_PX = 152;
export const STICK_BASE_RADIUS_PX = STICK_BASE_DIAMETER_PX / 2;
/** Drawn knob diameter, px. */
export const STICK_KNOB_DIAMETER_PX = 48;
/**
 * Finger travel that still reads as centred, px. The fly curve dead-zones at
 * FLY_STICK_DEAD_ZONE of full deflection; the stick itself zeroes inside the same fraction so
 * the picture and the game agree that a resting thumb means "no input".
 */
export const STICK_DEAD_ZONE_PX = STICK_TRAVEL_PX * FLY_STICK_DEAD_ZONE;
/**
 * No stick or look swipe may start within this many px of a screen edge: that strip belongs to
 * the OS gestures (iOS home/back, Android back), which would steal the finger mid-flight.
 */
export const TOUCH_EDGE_DEAD_ZONE_PX = 24;

export interface SafeAreaInsetsPx {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const ZERO_INSETS: SafeAreaInsetsPx = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * Measure env(safe-area-inset-*) once per touch start with a probe element (the only way to
 * read them from script). Any failure — old browser, test stub, detached probe — reads as 0,
 * and the 24 px floor in edgeDeadZonePx still guards the system-gesture strip.
 */
export function measureSafeAreaInsets(doc: Document | null = null): SafeAreaInsetsPx {
  try {
    const owner = doc ?? (typeof document === 'undefined' ? null : document);
    if (!owner?.createElement || typeof owner.body?.append !== 'function') return ZERO_INSETS;
    const probe = owner.createElement('div');
    probe.style.cssText =
      'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;' +
      'padding-top:env(safe-area-inset-top, 0px);padding-right:env(safe-area-inset-right, 0px);' +
      'padding-bottom:env(safe-area-inset-bottom, 0px);padding-left:env(safe-area-inset-left, 0px)';
    owner.body.append(probe);
    const view = owner.defaultView;
    const style = view?.getComputedStyle(probe);
    probe.remove();
    if (!style) return ZERO_INSETS;
    const px = (value: string): number => {
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    };
    return {
      top: px(style.paddingTop),
      right: px(style.paddingRight),
      bottom: px(style.paddingBottom),
      left: px(style.paddingLeft),
    };
  } catch {
    return ZERO_INSETS;
  }
}

/** Edge strip a touch start must stay out of: the gesture floor, widened by any notch inset. */
export function edgeDeadZonePx(insets: SafeAreaInsetsPx): number {
  return Math.max(TOUCH_EDGE_DEAD_ZONE_PX, insets.top, insets.right, insets.bottom, insets.left);
}

/** True when a canvas-relative point sits in the system-gesture strip along any edge. */
export function isInEdgeDeadZone(
  x: number,
  y: number,
  width: number,
  height: number,
  marginPx: number,
): boolean {
  return x < marginPx || y < marginPx || x > width - marginPx || y > height - marginPx;
}

/**
 * Clamp a floating-stick origin (canvas-relative) so the whole drawn base stays on screen.
 * A thumb that starts just outside the edge strip gets the stick pushed inward by up to one
 * base radius; deflection is then measured from the clamped origin the player actually sees.
 */
export function clampStickOrigin(
  x: number,
  y: number,
  width: number,
  height: number,
): { x: number; y: number } {
  const clampAxis = (value: number, span: number): number =>
    span <= STICK_BASE_DIAMETER_PX
      ? span / 2
      : Math.max(STICK_BASE_RADIUS_PX, Math.min(span - STICK_BASE_RADIUS_PX, value));
  return { x: clampAxis(x, width), y: clampAxis(y, height) };
}

/**
 * Stick deflection from a thumb delta in px (y positive = thumb moved up): each axis -1..1 at
 * the travel rim, zero inside the dead zone, diagonal magnitude never above 1.
 */
export function stickDeflectionFromDelta(dxPx: number, upPx: number): { x: number; y: number } {
  const magnitude = Math.hypot(dxPx, upPx);
  if (!Number.isFinite(magnitude) || magnitude <= STICK_DEAD_ZONE_PX) return { x: 0, y: 0 };
  const scale = Math.min(magnitude, STICK_TRAVEL_PX) / magnitude / STICK_TRAVEL_PX;
  return { x: dxPx * scale, y: upPx * scale };
}

/** Knob offset in px for a thumb delta: the same travel and dead zone the logic uses. */
export function stickKnobOffsetPx(dxPx: number, dyPx: number): { x: number; y: number } {
  const magnitude = Math.hypot(dxPx, dyPx);
  if (!Number.isFinite(magnitude) || magnitude <= STICK_DEAD_ZONE_PX) return { x: 0, y: 0 };
  const factor = Math.min(magnitude, STICK_TRAVEL_PX) / magnitude;
  return { x: dxPx * factor, y: dyPx * factor };
}
