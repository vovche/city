// One frame of the game, in the order everything reads everything else.
import { createPoliceSpikes } from './police-spikes';
import { shapeFlyStick } from '../camera/fly-touch';
import { createTickLoop } from '../game/loop';
import { BUTTON, TICK_DT, type PlayerInput } from '../game/state';
import { createOutdoorCulling } from '../render/outdoor-culling';
import { installStaticTiles } from '../render/static-tiles';
import { flyKeyboardHintVisible, hasFinePointer } from '../ui/hud';
import { createRemembrance } from './remembrance';
import { updatePedestrians, updateTraffic, updateWalkingVehicles } from './city-life';
import { stepDrivenCar, syncDrivenVisual, updateDriftEffects, type Driving } from './driving';
import { updateImpacts } from './player-impacts';
import type { Panels } from './panels';
import { streamSurvey, SURVEY_FLIGHT_RADIUS_TILES } from './survey-stream';
import type { Session } from './session';
import { createStuntMode } from './stunt-mode';
import { createWeatherDirector } from '../weather/director';
import { createStreetSound } from './street-sound';
import { createStation } from './station';
import { AT_HOME } from './town';
import { createTrainSound } from './train-sound';
import { createFootprints } from './footprints';
import { createInspection } from './inspection';
import { createNatureSound } from '../nature/sound';
import { createCathedralSound } from '../site/cathedral/sound';
import { handOver } from './sites';
import { flightAltitude } from './travel';

const MAX_FRAME_DT_S = 0.1;
/** Step of a frame drawn outside the render loop, s. */
const ONE_SHOT_DT_S = 1 / 60;
const MPS_TO_KMH = 3.6;

const HOLD_MPS = 2.1;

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
  let lastSample: PlayerInput | null = null;
  /** The player presses to move, for the statistics. */
  let asks = false;
  const stunts = createStuntMode(s);
  const spikes = createPoliceSpikes(s);
  const weather = createWeatherDirector(s);
  const footprints = createFootprints(s);
  const nature = createNatureSound(s);
  const cathedralSound = createCathedralSound(s);
  const remembrance =
    s.params.mode === 'build' || s.params.benchmark ? null : createRemembrance(s.audio);
  if (remembrance) s.onDispose(remembrance.dispose);
  let observing = false;
  const inspection = createInspection(s);
  const streetSound = createStreetSound(s);
  const trainSound = createTrainSound(s);
  // The passengers wait at the station of Okhtyrka.
  const station = AT_HOME ? createStation(s) : () => {};
  const ticks = createTickLoop(() => {
    const sample = s.input.sampleInput(++s.sequence);
    lastSample = sample;
    asks = sample.forward !== 0 || sample.strafe !== 0;
    if (s.site) {
      s.emotes?.steer(sample);
      s.previous = s.current ?? s.site.get();
      s.current = s.site.step(sample, TICK_DT);
      return;
    }
    if (!s.onFoot() || !s.walker) return;
    // Moves that lead the player to somebody, and those that end with the first step.
    s.emotes?.steer(sample);
    s.pumps?.steer(sample);
    if (!observing) s.brawl?.steer(sample, s.walker.get());
    s.previous = s.current ?? s.walker.get();
    const waiting = s.cathedral?.threshold.busy();
    s.current = s.walker.step(
      waiting ? { ...sample, forward: 0, strafe: 0, buttons: 0 } : sample,
      TICK_DT,
    );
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
        flyActive: flying && !s.localHud,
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

  const streamFlightGround = ({ x, z }: { x: number; z: number }): void =>
    streamSurvey(s, x, z, SURVEY_FLIGHT_RADIUS_TILES);

  const movePlayer = (dt: number, alpha: number): void => {
    if (s.heliActive && s.helicopter) {
      streamFlightGround(s.helicopter.pose());
      const sample = s.input.sampleInput(++s.sequence);
      asks = false;
      s.helicopter.update(dt, sample);
      s.helicopter.applyCamera(s.playerCamera.camera, dt);
    } else if (s.driveActive && s.drive && observing) {
      asks = false;
      s.drive.stop();
      syncDrivenVisual(s);
      s.drive.applyCamera(s.playerCamera.camera, dt);
    } else if (s.driveActive && s.drive) {
      const sample = s.input.sampleInput(++s.sequence);
      const yielding = s.law?.surrendered();
      const boost = !yielding && (sample.buttons & BUTTON.SPRINT) !== 0;
      const handbrake = (sample.buttons & BUTTON.HANDBRAKE) !== 0;
      asks = !yielding && sample.forward !== 0 && !handbrake;
      const nitro = stunts.nitro(!yielding && (sample.buttons & BUTTON.NITRO) !== 0, dt);
      const lost = s.sinking?.step(dt) ?? false;
      if (!lost && yielding) {
        // Brake against the current direction, then hold without engaging reverse.
        const speed = s.drive.pose().speed;
        const hold = Math.abs(speed) <= HOLD_MPS;
        stepDrivenCar(s, s.drive, dt, hold ? 0 : -Math.sign(speed), 0, false, hold, false);
      } else if (!lost)
        stepDrivenCar(s, s.drive, dt, sample.forward, sample.strafe, boost, handbrake, nitro);
      if (!lost) syncDrivenVisual(s);
      s.drive?.applyCamera(s.playerCamera.camera, dt);
    } else if (s.walk && s.previous && s.current) {
      const look = s.input.getLook();
      s.pitch = look.pitch;
      s.playerCamera.update(s.previous, s.current, alpha, look.pitch, look.yaw);
    } else if (!s.walk && s.editor) s.editor.update(dt);
    else if (!s.walk) {
      if (!s.params.benchmark && !s.keyboardOwned()) s.free.update(dt);
      streamFlightGround(s.free.get());
    }
  };

  const updateSpeed = (): void => {
    if (s.localHud) return s.hud.setSpeed(null);
    if (s.gliding) return s.hud.setSpeed(s.gliding.kmh);
    if (s.heliActive && s.helicopter)
      return s.hud.setSpeed(Math.abs(s.helicopter.pose().speed) * MPS_TO_KMH);
    if (s.driveActive && s.drive) {
      if (s.impacts.kind()) return s.hud.setSpeed(0, 0);
      const motion = s.drive.motion();
      return s.hud.setSpeed(motion.travel * MPS_TO_KMH, motion.forward);
    }
    s.hud.setSpeed(s.walk ? null : s.free.getSpeed() * MPS_TO_KMH);
  };

  /** The game stands still: only the replay moves and the town streams round it. */
  const showReplay = (dt: number): void => {
    if (s.world) culling.update();
    s.refreshStreaming();
    s.replays!.play(dt);
    s.birds?.hide();
    const eye = scene.activeCamera?.globalPosition;
    if (eye) s.parkedCars?.update(eye);
    s.city?.renderer.prepareFrame();
    s.zp.update();
    panels.update();
    scene.render();
  };

  /** `ticking`: real time passes for the walker; otherwise its newest state is drawn. */
  const step = (elapsed: number, ticking: boolean): void => {
    const dt = Math.min(MAX_FRAME_DT_S, elapsed);
    const nowMs = Date.now();
    observing = remembrance?.update(nowMs) ?? false;
    const cityDt = observing ? 0 : dt;
    if (ticking) s.stats?.frame(elapsed, asks);
    if (s.replays?.playing) {
      cathedralSound.silence();
      s.friends?.frame(dt);
      showReplay(cityDt);
      return;
    }
    const walkerFrom = s.walkerOnRoad();
    if (walkerFrom) streamSurvey(s, walkerFrom.x, walkerFrom.z);
    // Tick before the frame readers: the avatar and the camera blend the same pair of states.
    const blending =
      ticking && !s.stage && !s.driveActive && !s.heliActive && s.walk && s.previous && s.current;
    const alpha = blending ? ticks.frame(elapsed) : 1;
    if (s.world) culling.update();
    s.refreshStreaming();
    syncFlyControls();
    if (!s.heliActive) s.helicopter?.update(dt, null);
    if (!observing) {
      s.stage?.step(dt);
      s.brawl?.update(dt);
    }
    s.emotes?.update(dt);
    movePlayer(dt, alpha);
    stunts.update(cityDt);
    handOver(s, lastSample, ticking ? cityDt : 0);
    const siteEye = s.scene.activeCamera?.globalPosition;
    if (siteEye) {
      s.school?.update(siteEye.x, siteEye.z);
      s.cathedral?.update(siteEye.x, siteEye.z);
      s.lyceum?.update(siteEye.x, siteEye.z);
      s.station?.update(siteEye.x, siteEye.z);
      s.cinema?.update(siteEye.x, siteEye.z);
      s.planetarium?.update(siteEye.x, siteEye.z);
    }
    if (!observing) updateDriftEffects(s, dt);
    s.crossings?.update(cityDt);
    station(cityDt);
    const eye = scene.activeCamera?.globalPosition;
    if (eye) {
      updateTraffic(s, cityDt, eye, observing);
      s.parkedCars?.update(eye);
    }
    if (observing) {
      for (const car of s.law?.policeCars() ?? []) car.motor.stop();
    } else {
      s.law?.update(dt);
      spikes(dt);
    }
    if (eye) updateWalkingVehicles(s, eye);
    const impacts = observing ? null : updateImpacts(s, dt, walkerFrom);
    // Place the drivers against this frame's bus transforms.
    s.buses?.frame(cityDt);
    updatePedestrians(s, dt, impacts);
    s.birds?.update(dt, impacts?.moving);
    if (!observing) s.rescue?.update(dt);
    driving.update(cityDt);
    if (!observing) inspection(dt);
    if (!observing) s.kicks?.update();
    if (!observing) s.arena?.update(cityDt);
    updateSpeed();
    const slowFlight = !s.walk && !s.driveActive && !s.heliActive && !s.gliding && s.free.isSlow();
    s.hud.setSpeedMode(slowFlight ? 'повільно · C' : null);
    s.hud.setAltitude(s.gliding ? s.gliding.metres : flightAltitude(s));
    weather.update(dt);
    footprints(dt);
    nature.update(dt);
    cathedralSound.update(nowMs);
    streetSound(cityDt);
    trainSound(cityDt);
    panels.update();
    s.economy?.update(dt);
    if (!observing) {
      s.race?.update(dt);
      s.orders?.update(dt);
      s.exam?.update(dt);
    }
    s.friends?.frame(dt);
    s.replays?.record(dt);
    s.dayCycle?.update(dt);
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
      // A readiness callback can arrive after the WebGL loop has already stopped.
      if (s.contextLost) return;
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
    reset() {
      ticks.reset();
      cathedralSound.silence();
    },
  };
}
