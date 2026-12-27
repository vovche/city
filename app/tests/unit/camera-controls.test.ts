import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { PlayerState } from '../../src/game/state';
import { createPlayerCamera } from '../../src/camera/player-camera';
import { createPlayerInput } from '../../src/input/player-input';

const EYE_M = 1.5;
const BACK_M = 3;
const NEAR_WALL_MARGIN_M = 0.2;

const state = (x = 0, y = 0, z = 0, yaw = 0): PlayerState => ({
  x,
  y,
  z,
  yaw,
  pitch: 0,
  vy: 0,
  grounded: true,
  buttons: 0,
  lastSeq: 0,
});

function setup() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  return { engine, scene };
}

describe('player camera modes', () => {
  test('toggle cycles first, third, orbit and back', () => {
    const { engine, scene } = setup();
    try {
      const cam = createPlayerCamera(scene);
      expect(cam.mode).toBe('first');
      expect(cam.firstPerson).toBe(true);
      cam.toggle();
      expect(cam.mode).toBe('third');
      expect(cam.firstPerson).toBe(false);
      cam.toggle();
      expect(cam.mode).toBe('orbit');
      cam.toggle();
      expect(cam.mode).toBe('first');
      cam.setMode('orbit');
      expect(cam.mode).toBe('orbit');
      cam.setMode('third');
      expect(cam.mode).toBe('third');
      cam.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('orbit places the camera behind the look yaw and pitch, aimed at eye height', () => {
    const { engine, scene } = setup();
    try {
      const cam = createPlayerCamera(scene);
      cam.setMode('orbit');
      const lookYaw = 0.7;
      const pitch = -0.25;
      const player = state(1.5, 0.2, -2.3);
      cam.update(player, player, 1, pitch, lookYaw);
      const pose = cam.get();
      const cp = Math.cos(pitch);
      const expected = [
        1.5 - BACK_M * -Math.sin(lookYaw) * cp,
        0.2 + EYE_M - BACK_M * Math.sin(pitch),
        -2.3 - BACK_M * -Math.cos(lookYaw) * cp,
      ];
      expect(pose.x).toBeCloseTo(expected[0]!, 5);
      expect(pose.y).toBeCloseTo(expected[1]!, 5);
      expect(pose.z).toBeCloseTo(expected[2]!, 5);
      expect(pose.yaw).toBeCloseTo(lookYaw, 5);
      expect(pose.pitch).toBeCloseTo(pitch, 5);
      cam.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('orbit look is independent of body yaw; first person follows body yaw', () => {
    const { engine, scene } = setup();
    try {
      const cam = createPlayerCamera(scene);
      const player = state(0, 0, 0, 0);
      cam.setMode('orbit');
      cam.update(player, player, 1, 0, Math.PI / 2);
      const body = scene.getMeshByName('player-body')!;
      expect(cam.get().yaw).toBeCloseTo(Math.PI / 2, 5);
      expect(cam.get().x).toBeCloseTo(3, 5);
      expect(body.rotation.y).toBeCloseTo(0, 5);
      cam.setMode('first');
      cam.update(player, player, 1, 0, Math.PI / 2);
      expect(cam.get().yaw).toBeCloseTo(0, 5);
      expect(cam.get().x).toBeCloseTo(0, 5);
      cam.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('fixed third person stays behind the body regardless of look yaw', () => {
    const { engine, scene } = setup();
    try {
      const cam = createPlayerCamera(scene);
      cam.setMode('third');
      const player = state(0, 0, 0, Math.PI / 2);
      cam.update(player, player, 1, 0, 0);
      const pose = cam.get();
      expect(pose.x).toBeCloseTo(BACK_M, 5);
      expect(pose.y).toBeCloseTo(EYE_M + 1, 5);
      expect(pose.z).toBeCloseTo(0, 5);
      expect(pose.yaw).toBeCloseTo(Math.PI / 2, 5);
      expect(scene.getMeshByName('player-body')!.rotation.y).toBeCloseTo(Math.PI / 2, 5);
      cam.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('collision stops before a pickable wall and never crosses the pivot', () => {
    const { engine, scene } = setup();
    try {
      const cam = createPlayerCamera(scene);
      cam.setMode('third');
      const player = state(0, 0, 0, 0);
      const length = Math.hypot(1, BACK_M);
      const dirY = 1 / length;
      const dirZ = BACK_M / length;
      const wall = CreateBox('wall', { width: 4, height: 4, depth: 0.02 }, scene);
      wall.material = new StandardMaterial('wall-material', scene);
      wall.position.set(0, EYE_M, 1);
      wall.computeWorldMatrix(true);
      cam.update(player, player, 1, 0);
      const stopped = cam.get();
      const expectedAlong = (1 - 0.01) / dirZ - NEAR_WALL_MARGIN_M;
      expect(stopped.z).toBeCloseTo(dirZ * expectedAlong, 4);
      expect(stopped.y).toBeCloseTo(EYE_M + dirY * expectedAlong, 4);
      expect(Math.hypot(stopped.y - EYE_M, stopped.z)).toBeLessThan(length);

      wall.position.set(0, EYE_M, 0.03);
      wall.computeWorldMatrix(true);
      cam.update(player, player, 1, 0);
      const clamped = cam.get();
      expect(clamped.x).toBeCloseTo(0, 5);
      expect(clamped.y).toBeCloseTo(EYE_M, 5);
      expect(clamped.z).toBeCloseTo(0, 5);
      cam.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('shape changes update eye height and disposal releases camera and body', () => {
    const { engine, scene } = setup();
    try {
      const cam = createPlayerCamera(scene);
      cam.setHeight(1.2);
      const player = state(4, 0.5, -1);
      cam.update(player, player, 1, 0);
      expect(cam.get().y).toBeCloseTo(0.5 + 1.1, 5);
      const body = scene.getMeshByName('player-body')!;
      cam.dispose();
      expect(body.isDisposed()).toBe(true);
      expect(cam.camera.isDisposed()).toBe(true);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});

function installDom() {
  const win = new EventTarget();
  const canvas = new EventTarget();
  let lockRequests = 0;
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
    requestPointerLock: () => {
      lockRequests++;
    },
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
    fire,
    key: (type: string, code: string): void => fire(win, type, { code, repeat: false }),
    touch: (type: string, id: number, x: number, y: number): void =>
      fire(canvas, type, { pointerType: 'touch', pointerId: id, clientX: x, clientY: y }),
    blur: (): void => fire(win, 'blur'),
    lockRequests: () => lockRequests,
    restore(): void {
      for (const [name, value] of Object.entries(saved)) {
        if (value === undefined) delete globals[name];
        else globals[name] = value;
      }
    },
  };
}

describe('player input boundaries', () => {
  test('on a ladder, keys and the stick can stop and reverse in every camera', () => {
    const dom = installDom();
    try {
      let mode: 'first' | 'third' | 'orbit' = 'orbit';
      let climbing = true;
      const input = createPlayerInput(dom.canvas, () => undefined, {
        getCameraMode: () => mode,
        getClimbing: () => climbing,
        touch: 'on',
      });
      input.setLook(2.3, 0.5);
      for (mode of ['orbit', 'first', 'third'] as const) {
        for (const [up, down] of [
          ['KeyW', 'KeyS'],
          ['ArrowUp', 'ArrowDown'],
        ] as const) {
          dom.key('keydown', up);
          expect(input.sampleInput(1).forward).toBe(1);
          dom.key('keyup', up);
          dom.key('keydown', 'KeyD');
          expect(input.sampleInput(2).forward).toBe(0);
          dom.key('keydown', down);
          expect(input.sampleInput(3).forward).toBe(-1);
          dom.key('keyup', down);
          dom.key('keyup', 'KeyD');
        }
        dom.touch('pointerdown', 1, 250, 680);
        dom.touch('pointermove', 1, 250, 590);
        expect(input.sampleInput(4).forward).toBeCloseTo(1);
        dom.touch('pointermove', 1, 250, 680);
        expect(input.sampleInput(5).forward).toBe(0);
        dom.touch('pointermove', 1, 250, 770);
        expect(input.sampleInput(6).forward).toBeCloseTo(-1);
        dom.touch('pointerup', 1, 250, 770);
      }
      mode = 'orbit';
      climbing = false;
      dom.key('keydown', 'KeyS');
      expect(input.sampleInput(7).forward).toBe(1);
      input.dispose();
    } finally {
      dom.restore();
    }
  });

  test('a driver in orbit keeps signed throttle and steering; a walker does not', () => {
    const dom = installDom();
    try {
      let driving = true;
      const input = createPlayerInput(dom.canvas, () => undefined, {
        touch: 'off',
        getCameraMode: () => 'orbit',
        getPlayerYaw: () => 0,
        getVehicle: () => driving,
      });
      dom.key('keydown', 'KeyS');
      dom.key('keydown', 'KeyD');
      expect(input.sampleInput(1)).toMatchObject({ forward: -1, strafe: 1, yaw: 0 });
      driving = false;
      expect(input.sampleInput(2)).toMatchObject({ forward: 1, strafe: 0 });
      input.dispose();
    } finally {
      dom.restore();
    }
  });
  test('orbit converts combined axes to camera-relative movement and idle body yaw', () => {
    const dom = installDom();
    try {
      let mode: 'first' | 'third' | 'orbit' = 'orbit';
      const input = createPlayerInput(dom.canvas, () => undefined, {
        getCameraMode: () => mode,
        getPlayerYaw: () => 0.4,
        touch: 'off',
      });
      input.setLook(Math.PI / 2, 0);
      dom.key('keydown', 'KeyW');
      dom.key('keydown', 'KeyD');
      const moving = input.sampleInput(1);
      expect(moving.forward).toBeCloseTo(1, 6);
      expect(moving.strafe).toBe(0);
      expect(moving.yaw).toBeCloseTo(Math.PI / 4, 6);
      dom.key('keyup', 'KeyW');
      dom.key('keyup', 'KeyD');
      const idle = input.sampleInput(2);
      expect(idle.forward).toBe(0);
      expect(idle.yaw).toBeCloseTo(0.4, 6);
      mode = 'first';
      dom.key('keydown', 'KeyW');
      const first = input.sampleInput(3);
      expect(first.forward).toBe(1);
      expect(first.strafe).toBe(0);
      expect(first.yaw).toBeCloseTo(Math.PI / 2, 6);
      input.dispose();
    } finally {
      dom.restore();
    }
  });

  test('touch off ignores gestures; touch on separates orbit look and movement', () => {
    const dom = installDom();
    try {
      const options = {
        getCameraMode: () => 'orbit' as const,
        getPlayerYaw: () => 0.3,
      };
      const off = createPlayerInput(dom.canvas, () => undefined, { ...options, touch: 'off' });
      dom.touch('pointerdown', 1, 250, 680);
      dom.touch('pointermove', 1, 250, 500);
      expect(off.sampleInput(1).forward).toBe(0);
      expect(off.getLook().yaw).toBeCloseTo(0, 6);
      off.dispose();

      let stickState: unknown = null;
      const on = createPlayerInput(dom.canvas, () => undefined, {
        ...options,
        touch: 'on',
        onTouchStick: s => {
          stickState = s;
        },
      });
      dom.touch('pointerdown', 2, 750, 500);
      dom.touch('pointermove', 2, 830, 500);
      expect(on.getLook().yaw).toBeCloseTo(-0.4, 6);
      expect(on.sampleInput(2).yaw).toBeCloseTo(0.3, 6);
      dom.touch('pointerdown', 3, 250, 680);
      expect(stickState).toEqual({
        active: true,
        originX: 250,
        originY: 680,
        currentX: 250,
        currentY: 680,
      });
      dom.touch('pointermove', 3, 250, 500);
      expect(stickState).toEqual({
        active: true,
        originX: 250,
        originY: 680,
        currentX: 250,
        currentY: 500,
      });
      const moving = on.sampleInput(3);
      expect(moving.forward).toBeCloseTo(1, 6);
      expect(moving.strafe).toBe(0);
      expect(moving.yaw).toBeCloseTo(-0.4, 6);
      dom.fire(dom.canvas, 'lostpointercapture', { pointerId: 3 });
      expect(stickState).toBeNull();
      expect(on.sampleInput(4).forward).toBe(0);
      dom.touch('pointerdown', 4, 250, 680);
      dom.touch('pointermove', 4, 250, 500);
      dom.blur();
      expect(stickState).toBeNull();
      expect(on.sampleInput(5).forward).toBe(0);
      on.dispose();
    } finally {
      dom.restore();
    }
  });

  test('a mouse click locks the pointer on hybrid touch devices', () => {
    const dom = installDom();
    try {
      const globals = globalThis as Record<string, unknown>;
      globals.window = { ontouchstart: {} };
      const input = createPlayerInput(dom.canvas, () => undefined);
      dom.fire(dom.canvas, 'pointerdown', { pointerType: 'mouse', pointerId: 5 });
      dom.fire(dom.canvas, 'click');
      expect(dom.lockRequests()).toBe(1);
      dom.touch('pointerdown', 6, 600, 300);
      dom.fire(dom.canvas, 'click');
      expect(dom.lockRequests()).toBe(1);
      input.dispose();
      delete globals.window;
    } finally {
      dom.restore();
    }
  });
});
