// One frame of the game, in the order everything reads everything else.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { shapeFlyStick } from '../camera/fly-touch';
import { createTickLoop } from '../game/loop';
import { BUTTON, TICK_DT } from '../game/state';
import { createOutdoorCulling } from '../render/outdoor-culling';
import { installStaticTiles } from '../render/static-tiles';
import { flyKeyboardHintVisible, hasFinePointer } from '../ui/hud';
import type { PedestrianTraffic } from './city-impacts';
import { updateTraffic } from './city-life';
import { stepDrivenCar, syncDrivenVisual, updateDriftEffects, type Driving } from './driving';
import { updateImpacts } from './player-impacts';
import type { Panels } from './panels';
import type { Session } from './session';
import { flightAltitude } from './travel';

const MAX_FRAME_DT_S = 0.1;
/** Step of a frame drawn outside the render loop, s. */
const ONE_SHOT_DT_S = 1 / 60;
const MPS_TO_KMH = 3.6;

export interface Frame {
  /** A frame of the render loop; `dt` seconds since the previous one. */
  render(dt: number): void;
  /** One complete frame outside the render loop, after everything has compiled. */
  renderOnce(): Promise<void>;
  /** Draws `frames` frames back to back; each waits for the GPU. Returns ms per frame. */
  measureFrames(frames: number): Promise<number[]>;
  /** Forgets the time that passed while the tab was hidden. */
  reset(): void;
}

export function createFrame(s: Session, driving: Driving, panels: Panels): Frame {
  const { scene, engine } = s;
  const culling = createOutdoorCulling(scene, () => s.world);
  installStaticTiles(scene, () => (s.editor ? null : s.world));
  const ticks = createTickLoop(() => {
    const sample = s.input.sampleInput(++s.sequence);
    if (s.schoolActive && s.school?.walker) {
      s.emotes?.steer(sample);
      s.previous = s.current ?? s.school.walker.get();
      s.current = s.school.step(sample, TICK_DT);
      return;
    }
    if (!s.onFoot() || !s.walker) return;
    // Moves that lead the player to somebody, and those that end with the first step.
    s.emotes?.steer(sample);
    s.brawl?.steer(sample, s.walker.get());
    s.previous = s.current ?? s.walker.get();
    s.current = s.walker.step(sample, TICK_DT);
  });

  /**
   * Touch flight follows the free camera, never the walker or the car: the pad swaps to its
   * fly cluster, the desktop gets its key line, and the shaped stick and look feed the camera.
   */
  const syncFlyControls = (): void => {
    const flying =
      !s.walk &&
      !s.driveActive &&
      s.editor === null &&
      !s.owns('appearance') &&
      !s.owns('settings');
    s.touchControls.setFlyMode(flying);
    // A hidden pad does not imply a keyboard (touch=off on a coarse phone): the key line is due
    // only with a fine pointer; the pad's own fly buttons cover touch.
    const touchPadVisible = s.touchControls.visible;
    s.hud.setFlyControlsHint(
      flyKeyboardHintVisible({
        flyActive: flying,
        touchPadVisible,
        // A media query every frame is asked only when the answer counts.
        finePointer: flying && !touchPadVisible && hasFinePointer(),
      }),
    );
    const look = s.input.takeTouchLookDelta();
    if (!flying) {
      s.free.setTouchMove(null);
      return;
    }
    if (look.dx !== 0 || look.dy !== 0) s.free.addLook(look.dx, look.dy);
    const stick = s.input.getStick();
    const { forward, right } = shapeFlyStick(stick.x, stick.y);
    const up = Number(s.flyTouch.up) - Number(s.flyTouch.down);
    s.free.setTouchMove({ forward, right, up, boost: s.flyTouch.boost });
  };

  const movePlayer = (dt: number, alpha: number): void => {
    if (s.heliActive && s.helicopter) {
      const sample = s.input.sampleInput(++s.sequence);
      s.helicopter.update(dt, sample);
      s.helicopter.applyCamera(s.playerCamera.camera, dt);
    } else if (s.driveActive && s.drive) {
      const sample = s.input.sampleInput(++s.sequence);
      const boost = (sample.buttons & BUTTON.SPRINT) !== 0;
      const handbrake = (sample.buttons & BUTTON.HANDBRAKE) !== 0;
      stepDrivenCar(s, s.drive, dt, sample.forward, sample.strafe, boost, handbrake);
      s.drive.applyCamera(s.playerCamera.camera, dt);
      syncDrivenVisual(s);
    } else if (s.walk && s.previous && s.current) {
      const look = s.input.getLook();
      s.pitch = look.pitch;
      s.playerCamera.update(s.previous, s.current, alpha, look.pitch, look.yaw);
    } else if (!s.walk && s.editor) s.editor.update(dt);
    else if (!s.walk && !s.keyboardOwned()) s.free.update(dt);
  };

  const updatePedestrians = (dt: number, { moving, stoppedCar }: PedestrianTraffic): void => {
    if (!s.pedestrians) return;
    const camera = scene.activeCamera;
    const { x, z, yaw } = s.current ?? { x: 0, z: 0, yaw: 0 };
    if (!camera) {
      s.pedestrians.update(dt, x, z, yaw, moving, stoppedCar);
      return;
    }
    const direction = camera.getDirection(new Vector3(0, 0, -1));
    const horizontal = Math.hypot(direction.x, direction.z);
    const facing =
      horizontal > 0.05 ? Math.atan2(-direction.x / horizontal, -direction.z / horizontal) : yaw;
    s.pedestrians.update(dt, camera.position.x, camera.position.z, facing, moving, stoppedCar);
  };

  const speedKmh = (): number | null => {
    if (s.heliActive && s.helicopter) return Math.abs(s.helicopter.pose().speed) * MPS_TO_KMH;
    if (s.driveActive && s.drive)
      return s.impacts.kind() ? 0 : s.drive.motion().travel * MPS_TO_KMH;
    return s.walk ? null : s.free.getSpeed() * MPS_TO_KMH;
  };

  /** `ticking`: real time passes for the walker; otherwise its newest state is drawn. */
  const step = (elapsed: number, ticking: boolean): void => {
    const dt = Math.min(MAX_FRAME_DT_S, elapsed);
    const walkerFrom = s.walkerOnRoad();
    // Tick before the frame readers: the avatar and the camera blend the same pair of states.
    const blending =
      ticking && !s.stage && !s.driveActive && !s.heliActive && s.walk && s.previous && s.current;
    const alpha = blending ? ticks.frame(elapsed) : 1;
    if (s.world) culling.update();
    s.refreshStreaming();
    syncFlyControls();
    if (!s.heliActive) s.helicopter?.update(dt, null);
    s.stage?.step(dt);
    s.brawl?.update(dt);
    s.emotes?.update(dt);
    movePlayer(dt, alpha);
    if (s.schoolActive && s.school?.walker && s.current) {
      if (!s.school.contains(s.current.x, s.current.z)) {
        s.schoolActive = false;
        s.walker?.place(s.current.x, s.current.z, s.current.yaw);
        s.snapToWalker();
        s.input.setLook(s.current.yaw, s.input.getLook().pitch);
        s.playerCamera.update(s.previous!, s.current, 1, s.pitch, s.current.yaw);
      }
    } else if (s.onFoot() && s.current && s.school?.contains(s.current.x, s.current.z)) {
      s.school.enter(s.current);
      s.schoolActive = true;
    }
    const siteEye = s.scene.activeCamera?.globalPosition;
    if (siteEye) s.school?.update(siteEye.x, siteEye.z);
    updateDriftEffects(s, dt);
    s.crossings?.update(dt);
    const eye = scene.activeCamera?.globalPosition;
    if (eye) {
      updateTraffic(s, dt, eye);
      s.parkedCars?.update(eye);
    }
    updatePedestrians(dt, updateImpacts(s, dt, walkerFrom));
    driving.update(dt);
    s.hud.setSpeed(speedKmh());
    s.hud.setAltitude(flightAltitude(s));
    panels.update();
    s.city?.renderer.prepareFrame();
    s.zp.update();
    scene.render();
  };

  /** `finish` runs before the frame is ended. */
  const draw = (finish?: () => void): void => {
    const started = performance.now();
    engine.beginFrame();
    step(ONE_SHOT_DT_S, false);
    // The optional readback is benchmark-only and must not look like a slow frame.
    s.lastFrameMs = performance.now() - started;
    finish?.();
    engine.endFrame();
  };
  const compiled = (): Promise<void> => new Promise(done => scene.executeWhenReady(() => done()));

  return {
    render(dt) {
      // dt is the interval since the previous loop start, so it includes a blocking import or
      // shader compile that just happened. The streamer reads it before the next render.
      if (Number.isFinite(dt) && dt > 0) s.lastFrameMs = dt * 1000;
      s.diagnostics?.onFrame(dt * 1000);
      step(dt, true);
    },
    async renderOnce() {
      await compiled();
      draw();
      await new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    },
    async measureFrames(frames) {
      await compiled();
      const gl = (engine as unknown as { _gl?: WebGL2RenderingContext })._gl;
      const pixel = new Uint8Array(4);
      // A 1-pixel readback blocks until the GPU process has really drawn the frame.
      const finish = (): void => gl?.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const times: number[] = [];
      for (let i = 0; i < frames; i++) {
        const started = performance.now();
        draw(finish);
        times.push(performance.now() - started);
      }
      return times;
    },
    reset: () => ticks.reset(),
  };
}
