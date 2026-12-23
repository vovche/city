// Touch-UX guards from work/integrate/touch-ux.md: one stick geometry for logic and picture,
// the system-gesture edge strip, long-press/pinch guards, phone quality defaults, iPhone
// fullscreen honesty, and the CSS contract (safe-area env(), >=44 px targets, dvh/svh shell).
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  STICK_BASE_DIAMETER_PX,
  STICK_BASE_RADIUS_PX,
  STICK_DEAD_ZONE_PX,
  STICK_KNOB_DIAMETER_PX,
  STICK_TRAVEL_PX,
  TOUCH_EDGE_DEAD_ZONE_PX,
  clampStickOrigin,
  edgeDeadZonePx,
  isInEdgeDeadZone,
  measureSafeAreaInsets,
  stickDeflectionFromDelta,
  stickKnobOffsetPx,
} from '../../src/input/touch-stick';
import {
  installTouchGestureGuards,
  isTextInputTarget,
  shouldSuppressContextMenu,
} from '../../src/ui/touch-guards';
import { QUALITY_SETTINGS, resolveDefaultQuality } from '../../src/render/quality-levels';
import { isFullscreenSupported } from '../../src/ui/fullscreen';

const ROOT = resolve(import.meta.dirname, '../..');
const uiCss = readFileSync(resolve(ROOT, 'src/ui/ui.css'), 'utf8');
const indexHtml = readFileSync(resolve(ROOT, 'index.html'), 'utf8');

/** First declaration block for a selector, without the selector itself. */
function block(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`${escaped} \\{([^}]*)\\}`).exec(css);
  if (!match) throw new Error(`no CSS block for ${selector}`);
  return match[1]!;
}

describe('shared stick geometry', () => {
  test('the knob at full travel exactly reaches the base ring, never past it', () => {
    expect(STICK_TRAVEL_PX + STICK_KNOB_DIAMETER_PX / 2).toBe(STICK_BASE_RADIUS_PX);
    expect(STICK_BASE_DIAMETER_PX).toBeGreaterThanOrEqual(120);
  });

  test('knob offset uses the logical travel and stays centred in the dead zone', () => {
    expect(stickKnobOffsetPx(3, -4)).toEqual({ x: 0, y: 0 });
    expect(stickKnobOffsetPx(STICK_TRAVEL_PX, 0)).toEqual({ x: STICK_TRAVEL_PX, y: 0 });
    // Beyond the rim the knob stops at the rim while the finger keeps going.
    const beyond = stickKnobOffsetPx(STICK_TRAVEL_PX * 3, 0);
    expect(beyond.x).toBe(STICK_TRAVEL_PX);
    // A 45/90-style split cannot hide here: picture travel and logic travel are one constant.
    const deflection = stickDeflectionFromDelta(STICK_TRAVEL_PX, 0);
    expect(deflection.x).toBe(1);
    expect(STICK_DEAD_ZONE_PX).toBeLessThan(STICK_TRAVEL_PX);
    expect(STICK_DEAD_ZONE_PX).toBeGreaterThan(0);
  });

  test('deflection is zero in the dead zone and unit at the rim', () => {
    expect(stickDeflectionFromDelta(2, 2)).toEqual({ x: 0, y: 0 });
    expect(stickDeflectionFromDelta(0, STICK_TRAVEL_PX * 4)).toEqual({ x: 0, y: 1 });
    const diagonal = stickDeflectionFromDelta(STICK_TRAVEL_PX, STICK_TRAVEL_PX);
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1, 6);
  });

  test('the origin clamp keeps the whole base inside, centred on tiny viewports', () => {
    expect(clampStickOrigin(10, 900, 390, 844)).toEqual({
      x: STICK_BASE_RADIUS_PX,
      y: 844 - STICK_BASE_RADIUS_PX,
    });
    expect(clampStickOrigin(200, 400, 390, 844)).toEqual({ x: 200, y: 400 });
    expect(clampStickOrigin(5, 5, 120, 100)).toEqual({ x: 60, y: 50 });
  });
});

describe('edge dead zone against system gestures', () => {
  test('the strip is the 24 px floor, widened by any notch inset', () => {
    expect(edgeDeadZonePx({ top: 0, right: 0, bottom: 0, left: 0 })).toBe(TOUCH_EDGE_DEAD_ZONE_PX);
    expect(edgeDeadZonePx({ top: 47, right: 47, bottom: 34, left: 47 })).toBe(47);
    expect(edgeDeadZonePx({ top: 0, right: 0, bottom: 34, left: 0 })).toBe(34);
  });

  test('all four edges are dead inside the margin and live outside it', () => {
    const w = 844;
    const h = 390;
    const m = 47;
    expect(isInEdgeDeadZone(m - 1, 200, w, h, m)).toBe(true);
    expect(isInEdgeDeadZone(200, m - 1, w, h, m)).toBe(true);
    expect(isInEdgeDeadZone(w - m + 1, 200, w, h, m)).toBe(true);
    expect(isInEdgeDeadZone(200, h - m + 1, w, h, m)).toBe(true);
    expect(isInEdgeDeadZone(m, 200, w, h, m)).toBe(false);
    expect(isInEdgeDeadZone(400, 200, w, h, m)).toBe(false);
  });

  test('safe-area insets are measured from a probe and fall back to zero', () => {
    const probe = { style: { cssText: '' }, remove: () => undefined };
    const fakeDoc = {
      createElement: () => probe,
      body: { append: () => undefined },
      defaultView: {
        getComputedStyle: () => ({
          paddingTop: '47px',
          paddingRight: '47px',
          paddingBottom: '34px',
          paddingLeft: '47px',
        }),
      },
    };
    expect(measureSafeAreaInsets(fakeDoc as unknown as Document)).toEqual({
      top: 47,
      right: 47,
      bottom: 34,
      left: 47,
    });
    // A document without createElement (test stubs, ancient engines) reads as zero insets.
    expect(measureSafeAreaInsets({} as unknown as Document)).toEqual({
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    });
    expect(measureSafeAreaInsets(null)).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });
});

describe('long-press and pinch guards', () => {
  test('contextmenu is suppressed on the pad, never over text fields', () => {
    expect(shouldSuppressContextMenu(true, { tagName: 'CANVAS' })).toBe(true);
    expect(shouldSuppressContextMenu(true, { tagName: 'BUTTON' })).toBe(true);
    expect(shouldSuppressContextMenu(true, { tagName: 'INPUT' })).toBe(false);
    expect(shouldSuppressContextMenu(true, { tagName: 'textarea' })).toBe(false);
    expect(shouldSuppressContextMenu(true, { isContentEditable: true })).toBe(false);
    expect(shouldSuppressContextMenu(false, { tagName: 'CANVAS' })).toBe(false);
    expect(isTextInputTarget(null)).toBe(false);
  });

  test('installed guards preventDefault only while active and uninstall removes them', () => {
    const target = new EventTarget();
    let active = true;
    const uninstall = installTouchGestureGuards(
      target as unknown as Parameters<typeof installTouchGestureGuards>[0],
      () => active,
    );
    const fire = (type: string): Event => {
      const event = new Event(type, { cancelable: true });
      // Event.target is set by dispatch; pin the fake canvas target the guard inspects.
      Object.defineProperty(event, 'target', { value: { tagName: 'CANVAS' } });
      target.dispatchEvent(event);
      return event;
    };
    expect(fire('contextmenu').defaultPrevented).toBe(true);
    expect(fire('gesturestart').defaultPrevented).toBe(true);
    expect(fire('gesturechange').defaultPrevented).toBe(true);
    active = false;
    expect(fire('contextmenu').defaultPrevented).toBe(false);
    expect(fire('gesturestart').defaultPrevented).toBe(false);
    active = true;
    uninstall();
    expect(fire('contextmenu').defaultPrevented).toBe(false);
    expect(fire('gesturestart').defaultPrevented).toBe(false);
  });
});

describe('phone quality defaults', () => {
  test('coarse pointers start on low, fine pointers on medium, explicit wins', () => {
    expect(resolveDefaultQuality(null, true)).toBe('low');
    expect(resolveDefaultQuality(null, false)).toBe('medium');
    expect(resolveDefaultQuality('high', true)).toBe('high');
    expect(resolveDefaultQuality('medium', true)).toBe('medium');
    expect(resolveDefaultQuality('low', false)).toBe('low');
  });

  test('medium is DPR-capped at 2x instead of rendering at native phone DPR', () => {
    const { scaling } = QUALITY_SETTINGS.medium;
    // At DPR 3 the panel renders at 1.5x CSS size, not 3x: a quarter of the old fragments.
    expect(scaling(3) * 3).toBeCloseTo(1.5, 6);
    expect(scaling(2) * 2).toBeCloseTo(1, 6);
    expect(scaling(1)).toBe(1);
    expect(scaling(0.5)).toBe(1);
  });
});

describe('fullscreen support detection', () => {
  test('standard and webkit APIs count; iPhone Safari (neither) does not', () => {
    const withStandard = { documentElement: { requestFullscreen: () => undefined } };
    const withWebkit = { documentElement: { webkitRequestFullscreen: () => undefined } };
    const without = { documentElement: {} };
    expect(isFullscreenSupported(withStandard as unknown as Document)).toBe(true);
    expect(isFullscreenSupported(withWebkit as unknown as Document)).toBe(true);
    expect(isFullscreenSupported(without as unknown as Document)).toBe(false);
    expect(isFullscreenSupported({} as unknown as Document)).toBe(false);
  });
});

describe('CSS contract: safe areas, targets, viewport units', () => {
  test('the fly hint keeps its portrait lift and pins under the chrome in landscape', () => {
    const hint = block(uiCss, '.bell-touch-fly-hint');
    expect(hint).toContain('bottom: calc(272px + env(safe-area-inset-bottom');
    expect(hint).toContain('env(safe-area-inset-left');
    expect(hint).toContain('env(safe-area-inset-right');
    expect(hint).toContain('100dvh');
    const landscape = /@media \(max-height: 500px\) \{\s*\.bell-touch-fly-hint \{([^}]*)\}/.exec(
      uiCss,
    );
    if (!landscape) throw new Error('no short-height fly-hint rule');
    expect(landscape[1]).toContain('top: calc(64px + env(safe-area-inset-top');
    expect(landscape[1]).toContain('bottom: auto');
  });

  test('flight surroundings sit inside the notch and home-indicator insets', () => {
    expect(block(uiCss, '.bell-speed')).toContain('env(safe-area-inset-right');
    expect(block(uiCss, '.bell-speed')).toContain('env(safe-area-inset-bottom');
    expect(block(uiCss, '.bell-fly-hint')).toContain('env(safe-area-inset-bottom');
    expect(block(uiCss, '.bell-settings-open')).toContain('env(safe-area-inset-top');
    expect(block(uiCss, '.bell-settings-open')).toContain('env(safe-area-inset-right');
    expect(block(uiCss, '.bell-coords__toggle')).toContain('env(safe-area-inset-top');
    expect(block(uiCss, '.bell-coords__toggle')).toContain('env(safe-area-inset-left');
  });

  test('gear, coordinates toggle and its close are at least 44 px targets', () => {
    const gear = block(uiCss, '.bell-settings-open');
    expect(gear).toContain('width: 44px');
    expect(gear).toContain('height: 44px');
    expect(block(uiCss, '.bell-coords__toggle')).toContain('min-height: 44px');
    expect(block(uiCss, '.bell-coords__toggle')).toContain('min-width: 44px');
    expect(block(uiCss, '.bell-coords__close')).toContain('width: 44px');
    expect(block(uiCss, '.bell-coords__close')).toContain('height: 44px');
    expect(block(uiCss, '.bell-settings__close')).toContain('width: 44px');
  });

  test('shell is stable-height with overscroll locked; panels use dvh', () => {
    expect(indexHtml).toContain('overscroll-behavior: none');
    expect(indexHtml).toContain('height: 100svh');
    expect(indexHtml).not.toContain('height: 100dvh');
    expect(block(uiCss, '.bell-coords__panel')).toContain('100dvh');
    expect(block(uiCss, '.bell-settings__sheet')).toContain('100dvh');
  });

  test('walking pad and fly cluster are inset-aware in touch-controls', () => {
    const controls = readFileSync(resolve(ROOT, 'src/ui/touch-controls.ts'), 'utf8');
    expect(controls).toContain('env(safe-area-inset-right');
    expect(controls).toContain('env(safe-area-inset-bottom');
    expect(controls).not.toContain('backdropFilter');
    expect(controls).toContain("'-webkit-touch-callout'");
  });

  test('touch speed readout moves clear of the lower controls and the minimap', () => {
    const rule = block(uiCss, 'body.bell--touch .bell-speed');
    expect(rule).toContain('top: calc(64px + env(safe-area-inset-top');
    expect(rule).toContain('left: calc(10px + env(safe-area-inset-left');
    expect(rule).toContain('right: auto');
    expect(rule).toContain('bottom: auto');
    const controls = readFileSync(resolve(ROOT, 'src/ui/touch-controls.ts'), 'utf8');
    expect(controls).toContain("classList.toggle('bell--touch'");
    expect(controls).toContain("classList.remove('bell--touch')");
  });
});
