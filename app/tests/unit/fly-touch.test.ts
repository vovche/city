// Touch flight through the production boundaries: stick shaping (fly-touch.ts), the free camera
// consuming analogue axes (free-camera.ts), and the stick/look exposure of player-input.
import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import {
  CITY_TOUCH_FLY_BOOST_FACTOR,
  CITY_TOUCH_FLY_SPEED_MPS,
  FLY_STICK_DEAD_ZONE,
  flyTouchSpeedMps,
  shapeFlyStick,
} from '../../src/camera/fly-touch';
import { createFreeCamera } from '../../src/camera/free-camera';
import { createPlayerInput, type TouchStickState } from '../../src/input/player-input';
import { STICK_TRAVEL_PX } from '../../src/input/touch-stick';

const CRUISE_MPS = CITY_TOUCH_FLY_SPEED_MPS;
const BOOSTED_MPS = CRUISE_MPS * CITY_TOUCH_FLY_BOOST_FACTOR;

describe('fly stick shaping', () => {
  test('the dead zone reads as centred, including exactly at its edge', () => {
    expect(shapeFlyStick(0, 0)).toEqual({ forward: 0, right: 0 });
    expect(shapeFlyStick(0.1, 0.1)).toEqual({ forward: 0, right: 0 });
    expect(shapeFlyStick(0, FLY_STICK_DEAD_ZONE)).toEqual({ forward: 0, right: 0 });
    expect(shapeFlyStick(-FLY_STICK_DEAD_ZONE, 0)).toEqual({ forward: 0, right: 0 });
  });

  test('full deflection is full speed in every direction', () => {
    expect(shapeFlyStick(0, 1)).toEqual({ forward: 1, right: 0 });
    expect(shapeFlyStick(0, -1)).toEqual({ forward: -1, right: 0 });
    expect(shapeFlyStick(1, 0)).toEqual({ forward: 0, right: 1 });
    expect(shapeFlyStick(-1, 0)).toEqual({ forward: 0, right: -1 });
  });

  test('mid travel follows the smoothstep curve, not raw deflection', () => {
    // (0.575 - 0.15) / 0.85 = 0.5 of the usable travel; smoothstep keeps it at half speed
    // while anything just past the dead zone stays much gentler than the raw deflection.
    expect(shapeFlyStick(0, 0.575).forward).toBeCloseTo(0.5, 6);
    expect(shapeFlyStick(0, 0.32).forward).toBeLessThan(0.2);
    expect(shapeFlyStick(0, 0.32).forward).toBeGreaterThan(0);
  });

  test('diagonal deflection keeps its direction and never exceeds magnitude 1', () => {
    const diagonal = shapeFlyStick(1, 1);
    expect(diagonal.forward).toBeCloseTo(Math.SQRT1_2, 6);
    expect(diagonal.right).toBeCloseTo(Math.SQRT1_2, 6);
    expect(Math.hypot(diagonal.forward, diagonal.right)).toBeLessThanOrEqual(1);
    const beyond = shapeFlyStick(2, 0);
    expect(beyond.right).toBeCloseTo(1, 6);
  });

  test('city touch speeds are 40 km/h cruising and 200 km/h boosted', () => {
    expect(CRUISE_MPS * 3.6).toBeCloseTo(40, 6);
    expect(flyTouchSpeedMps(CRUISE_MPS, CITY_TOUCH_FLY_BOOST_FACTOR, false)).toBeCloseTo(
      CRUISE_MPS,
      6,
    );
    expect(BOOSTED_MPS * 3.6).toBeCloseTo(200, 6);
  });
});

function installDom() {
  const win = new EventTarget();
  const canvas = new EventTarget();
  Object.assign(canvas, {
    tabIndex: -1,
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      right: 1000,
      bottom: 1000,
      width: 1000,
      height: 1000,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }),
    setPointerCapture: () => undefined,
    hasPointerCapture: () => true,
    releasePointerCapture: () => undefined,
    focus: () => undefined,
    requestPointerLock: () => undefined,
  });
  const documentStub = Object.assign(new EventTarget(), {
    hidden: false,
    pointerLockElement: null,
    exitPointerLock: () => undefined,
  });
  const globals = globalThis as Record<string, unknown>;
  const saved = {
    addEventListener: globals.addEventListener,
    removeEventListener: globals.removeEventListener,
    document: globals.document,
    HTMLElement: globals.HTMLElement,
  };
  Object.assign(globalThis, {
    addEventListener: win.addEventListener.bind(win),
    removeEventListener: win.removeEventListener.bind(win),
    document: documentStub,
    HTMLElement: class {},
  });
  const fire = (target: EventTarget, type: string, event: Record<string, unknown> = {}): void => {
    target.dispatchEvent(Object.assign(new Event(type), event));
  };
  return {
    canvas: canvas as unknown as HTMLCanvasElement,
    key: (type: string, code: string): void => fire(win, type, { code, repeat: false }),
    touch: (type: string, id: number, x: number, y: number): void =>
      fire(canvas, type, { pointerType: 'touch', pointerId: id, clientX: x, clientY: y }),
    windowTouch: (type: string, id: number, x: number, y: number): void =>
      fire(win, type, { pointerType: 'touch', pointerId: id, clientX: x, clientY: y }),
    click: (pointerType: string): void => fire(canvas, 'click', { pointerType }),
    blur: (): void => fire(win, 'blur'),
    rotate: (): void => fire(win, 'orientationchange'),
    restore(): void {
      for (const [name, value] of Object.entries(saved)) {
        if (value === undefined) delete globals[name];
        else globals[name] = value;
      }
    },
  };
}

describe('free camera touch flight', () => {
  test('stick, vertical, boost and look move the camera; release stops it', () => {
    const dom = installDom();
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const free = createFreeCamera(scene, dom.canvas);
      free.setTouchSpeeds(CRUISE_MPS, CITY_TOUCH_FLY_BOOST_FACTOR);
      free.set({ x: 0, y: 100, z: 0, yaw: 0, pitch: 0 });

      // Full stick forward at yaw 0 looks down -z; one second at cruise covers 40 km/h.
      free.setTouchMove({ forward: 1, right: 0, up: 0, boost: false });
      free.update(1);
      expect(free.get().z).toBeCloseTo(-CRUISE_MPS, 5);
      expect(free.getSpeed()).toBeCloseTo(CRUISE_MPS, 5);

      // Half-strength shaped deflection cruises at half speed (the HUD follows the stick).
      const shaped = shapeFlyStick(0, 0.575);
      free.setTouchMove({ forward: shaped.forward, right: shaped.right, up: 0, boost: false });
      free.update(1);
      expect(free.get().z).toBeCloseTo(-CRUISE_MPS * 1.5, 5);
      expect(free.getSpeed()).toBeCloseTo(CRUISE_MPS * 0.5, 5);

      // Held boost reaches the 200 km/h cruise.
      free.setTouchMove({ forward: 1, right: 0, up: 0, boost: true });
      free.update(1);
      expect(free.get().z).toBeCloseTo(-CRUISE_MPS * 1.5 - BOOSTED_MPS, 5);
      expect(free.getSpeed()).toBeCloseTo(BOOSTED_MPS, 5);

      // Vertical buttons move along world Y regardless of pitch.
      free.setTouchMove({ forward: 0, right: 0, up: 1, boost: false });
      free.update(0.5);
      expect(free.get().y).toBeCloseTo(100 + CRUISE_MPS * 0.5, 5);
      free.setTouchMove({ forward: 0, right: 0, up: -1, boost: false });
      free.update(1);
      expect(free.get().y).toBeCloseTo(100 - CRUISE_MPS * 0.5, 5);

      // Releasing every finger stops the camera dead.
      free.setTouchMove(null);
      const stopped = free.get();
      free.update(1);
      expect(free.get()).toEqual(stopped);
      expect(free.getSpeed()).toBe(0);
      free.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
      dom.restore();
    }
  });

  test('stick axes turn with the view: right of a turned view is not world +x', () => {
    const dom = installDom();
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const free = createFreeCamera(scene, dom.canvas);
      free.setTouchSpeeds(CRUISE_MPS, CITY_TOUCH_FLY_BOOST_FACTOR);
      // Yaw 90 degrees: forward is -x, right is -z.
      free.set({ x: 0, y: 100, z: 0, yaw: Math.PI / 2, pitch: 0 });
      free.setTouchMove({ forward: 0, right: 1, up: 0, boost: false });
      free.update(1);
      expect(free.get().x).toBeCloseTo(0, 2);
      expect(free.get().z).toBeCloseTo(-CRUISE_MPS, 2);
      free.setTouchMove({ forward: 1, right: 0, up: 0, boost: false });
      free.update(1);
      expect(free.get().x).toBeCloseTo(-CRUISE_MPS, 2);
      expect(free.get().z).toBeCloseTo(-CRUISE_MPS, 2);
      free.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
      dom.restore();
    }
  });

  test('the right-thumb swipe rotates the view through addLook, pitch clamped', () => {
    const dom = installDom();
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const free = createFreeCamera(scene, dom.canvas);
      free.set({ x: 0, y: 100, z: 0, yaw: 0, pitch: 0 });
      free.addLook(100, 0);
      expect(free.get().yaw).toBeCloseTo(-0.5, 6);
      free.addLook(0, 100_000);
      expect(free.get().pitch).toBeLessThan(-1.5);
      expect(free.get().pitch).toBeGreaterThan(-1.56);
      free.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
      dom.restore();
    }
  });

  test('desktop keys keep their discrete speeds beside the touch input', () => {
    const dom = installDom();
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const free = createFreeCamera(scene, dom.canvas);
      free.setSpeeds(200 / 3.6, 2);
      free.setTouchSpeeds(CRUISE_MPS, CITY_TOUCH_FLY_BOOST_FACTOR);
      free.set({ x: 0, y: 100, z: 0, yaw: 0, pitch: 0 });
      dom.key('keydown', 'KeyW');
      free.update(1);
      expect(free.get().z).toBeCloseTo(-200 / 3.6, 5);
      expect(free.getSpeed()).toBeCloseTo(200 / 3.6, 5);
      dom.key('keydown', 'ShiftLeft');
      free.update(1);
      expect(free.get().z).toBeCloseTo(-600 / 3.6, 5);
      expect(free.getSpeed()).toBeCloseTo(400 / 3.6, 5);
      dom.key('keyup', 'KeyW');
      dom.key('keyup', 'ShiftLeft');
      dom.key('keydown', 'KeyE');
      free.update(1);
      expect(free.get().y).toBeCloseTo(100 + 200 / 3.6, 5);
      dom.key('keyup', 'KeyE');
      free.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
      dom.restore();
    }
  });
});

describe('player input stick and look for flight', () => {
  test('a throwing setPointerCapture does not abort stick or look setup', () => {
    const dom = installDom();
    try {
      Object.assign(dom.canvas, {
        setPointerCapture: () => {
          throw new Error('InvalidStateError');
        },
      });
      const input = createPlayerInput(dom.canvas, () => undefined, { touch: 'on' });
      dom.touch('pointerdown', 1, 250, 680);
      dom.touch('pointermove', 1, 250, 680 - STICK_TRAVEL_PX);
      expect(input.getStick()).toEqual({ x: 0, y: 1 });
      dom.touch('pointerdown', 2, 750, 500);
      dom.touch('pointermove', 2, 830, 500);
      expect(input.takeTouchLookDelta()).toEqual({ dx: 80, dy: 0 });
      input.dispose();
    } finally {
      dom.restore();
    }
  });

  test('a release that lands on the window (capture refused) still frees stick and look', () => {
    const dom = installDom();
    try {
      Object.assign(dom.canvas, {
        setPointerCapture: () => {
          throw new Error('InvalidStateError');
        },
        hasPointerCapture: () => false,
      });
      const input = createPlayerInput(dom.canvas, () => undefined, { touch: 'on' });
      dom.touch('pointerdown', 1, 250, 680);
      dom.touch('pointermove', 1, 250, 680 - STICK_TRAVEL_PX);
      expect(input.getStick()).toEqual({ x: 0, y: 1 });
      dom.touch('pointerdown', 2, 750, 500);
      dom.touch('pointermove', 2, 830, 500);
      // The finger slid off the canvas and lifted: the window release must clear both thumbs.
      dom.windowTouch('pointerup', 1, 250, 900);
      dom.windowTouch('pointercancel', 2, 900, 500);
      expect(input.getStick()).toEqual({ x: 0, y: 0 });
      dom.touch('pointermove', 2, 990, 500);
      expect(input.takeTouchLookDelta()).toEqual({ dx: 80, dy: 0 });
      input.dispose();
    } finally {
      dom.restore();
    }
  });

  test('the left thumb exposes stick deflection and the right thumb hands over look effort', () => {
    const dom = installDom();
    try {
      const input = createPlayerInput(dom.canvas, () => undefined, { touch: 'on' });
      // Left half is the stick: full up at the shared travel rim, raw deflection before it.
      dom.touch('pointerdown', 1, 250, 680);
      dom.touch('pointermove', 1, 250, 680 - STICK_TRAVEL_PX);
      expect(input.getStick()).toEqual({ x: 0, y: 1 });
      // Half travel shapes to half forward speed through the production curve.
      dom.touch('pointermove', 1, 250, 680 - STICK_TRAVEL_PX * 0.575);
      const stick = input.getStick();
      expect(shapeFlyStick(stick.x, stick.y).forward).toBeCloseTo(0.5, 6);
      // Right half is look: deltas accumulate until taken, then reset.
      dom.touch('pointerdown', 2, 750, 500);
      dom.touch('pointermove', 2, 830, 460);
      dom.touch('pointermove', 2, 840, 455);
      expect(input.takeTouchLookDelta()).toEqual({ dx: 90, dy: -45 });
      expect(input.takeTouchLookDelta()).toEqual({ dx: 0, dy: 0 });
      // Blur drops the stick and any untaken look effort.
      dom.blur();
      expect(input.getStick()).toEqual({ x: 0, y: 0 });
      input.dispose();
    } finally {
      dom.restore();
    }
  });

  test('a touch that starts in the edge strip never becomes a stick or a look swipe', () => {
    const dom = installDom();
    try {
      const seen: Array<TouchStickState | null> = [];
      const input = createPlayerInput(dom.canvas, () => undefined, {
        touch: 'on',
        onTouchStick: state => seen.push(state),
      });
      // Left edge (OS back gesture), top edge, and the right/top/bottom exteriors of the look side.
      for (const [id, x, y] of [
        [1, 8, 500],
        [2, 250, 4],
        [3, 992, 500],
        [4, 750, 996],
      ] as const) {
        dom.touch('pointerdown', id, x, y);
        dom.touch('pointermove', id, x + 40, y);
      }
      expect(input.getStick()).toEqual({ x: 0, y: 0 });
      expect(input.takeTouchLookDelta()).toEqual({ dx: 0, dy: 0 });
      expect(seen).toEqual([]);
      input.dispose();
    } finally {
      dom.restore();
    }
  });

  test('the stick stays on screen but moves from the actual touchdown', () => {
    const dom = installDom();
    try {
      const seen: Array<TouchStickState | null> = [];
      const input = createPlayerInput(dom.canvas, () => undefined, {
        touch: 'on',
        onTouchStick: state => seen.push(state),
      });
      // Just outside the 24 px edge strip: the drawn base (radius 76) would be clipped, so the
      // base moves inward. A tiny nudge still reads zero.
      dom.touch('pointerdown', 1, 30, 500);
      expect(seen.at(-1)).toMatchObject({ active: true, originX: 76, originY: 500, currentX: 76 });
      dom.touch('pointermove', 1, 32, 498);
      expect(input.getStick()).toEqual({ x: 0, y: 0 });
      dom.touch('pointermove', 1, 30 + STICK_TRAVEL_PX, 500);
      expect(seen.at(-1)).toMatchObject({ currentX: 76 + STICK_TRAVEL_PX });
      expect(input.getStick()).toEqual({ x: 1, y: 0 });
      input.dispose();
    } finally {
      dom.restore();
    }
  });

  test('inside the stick dead zone the game reads centred, and diagonals stay unit-length', () => {
    const dom = installDom();
    try {
      const input = createPlayerInput(dom.canvas, () => undefined, { touch: 'on' });
      dom.touch('pointerdown', 1, 250, 680);
      dom.touch('pointermove', 1, 253, 676);
      expect(input.getStick()).toEqual({ x: 0, y: 0 });
      dom.touch('pointermove', 1, 250 + STICK_TRAVEL_PX, 680 - STICK_TRAVEL_PX);
      const diagonal = input.getStick();
      expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1, 6);
      expect(diagonal.x).toBeGreaterThan(0);
      expect(diagonal.y).toBeGreaterThan(0);
      input.dispose();
    } finally {
      dom.restore();
    }
  });

  test('rotation drops an active stick and look instead of steering from stale axes', () => {
    const dom = installDom();
    try {
      const seen: Array<TouchStickState | null> = [];
      const input = createPlayerInput(dom.canvas, () => undefined, {
        touch: 'on',
        onTouchStick: state => seen.push(state),
      });
      dom.touch('pointerdown', 1, 250, 680);
      dom.touch('pointermove', 1, 250, 680 - STICK_TRAVEL_PX);
      dom.touch('pointerdown', 2, 750, 500);
      dom.touch('pointermove', 2, 790, 500);
      expect(input.getStick()).toEqual({ x: 0, y: 1 });
      dom.rotate();
      expect(input.getStick()).toEqual({ x: 0, y: 0 });
      expect(seen.at(-1)).toBeNull();
      // The pre-rotation look pointer is gone too: its later moves accumulate nothing.
      dom.touch('pointermove', 2, 900, 500);
      expect(input.takeTouchLookDelta()).toEqual({ dx: 40, dy: 0 });
      input.dispose();
    } finally {
      dom.restore();
    }
  });

  test('a touch click never requests pointer lock, a mouse click still does', () => {
    const dom = installDom();
    try {
      let lockRequests = 0;
      Object.assign(dom.canvas, {
        requestPointerLock: () => {
          lockRequests++;
        },
      });
      const input = createPlayerInput(dom.canvas, () => undefined);
      dom.click('touch');
      expect(lockRequests).toBe(0);
      dom.click('mouse');
      expect(lockRequests).toBe(1);
      input.dispose();
    } finally {
      dom.restore();
    }
  });
});
