import { signedSurveyDistance, surveyPackages } from './survey-catalog';
// Boot order of the game. Each step lives in its own module; shared state lives in `session.ts`.
import { flyFloor, surveyFlyFloor } from '../camera/fly-floor';
import { createFreeCamera } from '../camera/free-camera';
import { CITY_TOUCH_FLY_BOOST_FACTOR, CITY_TOUCH_FLY_SPEED_MPS } from '../camera/fly-touch';
import { createPlayerCamera } from '../camera/player-camera';
import { getAudioEngine } from '../audio/engine';
import { captureErrors, collectStats } from '../debug/bell-debug';
import { ShaderStartupError } from '../render/first-frame';
import { installClassicFog } from '../render/classic-fog';
import {
  createEngine,
  markWebGpuBoot,
  observeWebGpuBoot,
  resolveBackendWish,
} from '../render/gpu-backend';
import { createLighting } from '../render/lighting';
import { isCityGraded } from '../render/classic-look';
import { applyCityTime } from '../render/okh-art/city-time';
import { createHeadlights } from '../render/okh-art/headlights';
import { cityArt } from '../render/okh-art/textures';
import { createQualityControl } from '../render/quality';
import { createRenderContext, wantsAntialias } from '../render/scene';
import { installShaderGuard } from '../render/shader-guard';
import { TRAFFIC_LIMIT } from '../traffic/traffic';
import { createDiagnostics } from '../ui/diagnostics';
import { createLocate } from '../ui/diag-locate';
import { loadDiagSettings, saveDiagSettings, webGpuRestartUrl } from '../ui/diag-settings';
import { LOAD_FAILED_TEXT } from '../ui/load-progress';
import type { Overlay } from '../ui/overlay';
import { loadOperations } from '../operations/client';
import { loadPreferences } from '../ui/preferences';
import { nearbyTraffic } from './nearby-traffic';
import { installControls } from './controls';
import { corridorStreets } from './corridor-streets';
import { installDebugApi } from './debug-api';
import { createFrame, type Frame } from './frame';
import { createLayerControls } from './layer-controls';
import { loadCity } from './load-city';
import type { EarlyWorld } from './world-source';
import { isBenchmarkPage, parseParams } from './params';
import { createPlayStats } from './play-stats';
import { startPace, townRows } from './page-pace';
import { createRestart, followLostContext, showGraphicsError } from './restart';
import { rememberTown } from './town-choice';
import { startsDriving } from './resume';
import { Session } from './session';
import { createZpLook } from './zp-look';

/** Fly mode: 200 km/h, 400 km/h with Shift. */
const FLY_SPEED_MPS = 200 / 3.6;
const FLY_BOOST_FACTOR = 2;
const FLY_SLOW_SPEED_MPS = 50 / 3.6;

/** localStorage, or null where the browser forbids it. */
function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function hasCoarsePointer(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

interface Deferred {
  promise: Promise<void>;
  resolve(): void;
  reject(reason: unknown): void;
}

function deferred(): Deferred {
  let resolve!: () => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<void>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  promise.catch(() => undefined);
  return { promise, resolve, reject };
}

export async function startApp(
  canvas: HTMLCanvasElement,
  overlay: Overlay,
  earlyWorld?: EarlyWorld,
): Promise<void> {
  const storage = browserStorage();
  const operations = isBenchmarkPage(location.pathname) ? null : await loadOperations(storage);
  const params = parseParams(location.search, location.pathname, {
    ...loadPreferences(storage),
    ...operations?.settings,
  });
  const friends =
    params.mode === 'drive' && location.hash.startsWith('#play=')
      ? await import('../friends/game').then(module => module.enter(params)).catch(() => null)
      : null;
  if (!friends && location.hash.startsWith('#play=')) {
    alert('Не вдалося повернутися в кімнату. Увійди ще раз.');
    location.replace('/');
    return;
  }
  const surveyRoute = !friends ? params.surveyRoute : undefined;
  if (surveyRoute && params.freecam === null) params.at ??= surveyPackages[surveyRoute]!.start;
  if (params.mode === 'drive') rememberTown(storage);
  const s = new Session(canvas, params);
  s.friends = friends;
  if (operations) {
    s.operations = operations.config;
    s.managedSettings = operations.settings;
  }
  if (friends) s.onDispose(friends.close);
  captureErrors(s.errors);
  addEventListener('pagehide', () => s.dispose());
  // Back from the browser's cache of whole pages: this one let its town go when it was left.
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
  });
  let diag = loadDiagSettings(storage, location.search, params.frozen);

  // Engine. The fog include must be replaced before any scene material compiles.
  installClassicFog();
  const backend = resolveBackendWish(diag.webgpu, location.search, storage);
  if (backend.note) {
    // The previous WebGPU start crashed: the switch goes off so the next starts stay on WebGL2.
    diag = { ...diag, webgpu: false };
    saveDiagSettings(storage, diag);
    markWebGpuBoot(storage, null);
  }
  if (backend.webgpu) markWebGpuBoot(storage, 'pending');
  const created = await createEngine(canvas, wantsAntialias(), backend).catch(error => {
    console.error('Graphics startup failed', error);
    showGraphicsError(overlay, backend.webgpu);
    return null;
  });
  if (!created) {
    s.dispose();
    return;
  }
  if (created.note) console.warn(created.note);
  const { engine, scene } = createRenderContext(created.engine);
  const trial = backend.webgpu
    ? observeWebGpuBoot(storage, engine.isWebGPU, scene.onAfterRenderObservable)
    : null;
  if (trial) s.onDispose(trial.dispose);
  const shaderGuard = installShaderGuard(scene);
  s.shaderErrors = () => shaderGuard.getErrors().length;
  s.engine = engine;
  s.scene = scene;
  if (surveyRoute) {
    const { enableSurvey } = await import('./survey-stream');
    const stream = enableSurvey(s, surveyRoute);
    if (params.at) stream.update(params.at.x, params.at.z);
  }
  s.lighting = createLighting(scene);
  s.audio = getAudioEngine();
  s.restart = createRestart(s, overlay);
  startPace(s, hasCoarsePointer());
  s.startingInCar = startsDriving(s.resume, params.startInCar);
  // Even the classic town releases decoded textures after upload. Babylon alone cannot
  // rebuild them after a loss. Never reload an editor with unsaved changes.
  if (!engine.isWebGPU && !params.benchmark && params.mode !== 'build')
    followLostContext(s, overlay, s.restart);

  // Cameras
  s.walk = params.mode === 'drive' && params.freecam === null && s.resume?.kind !== 'air';
  const start = s.walk ? (s.resume ?? params.at) : (s.resume?.pose ?? params.freecam);
  if (start) void corridorStreets.preload(start.x, start.z);
  s.free = createFreeCamera(scene, canvas);
  if (!s.walk) s.free.setSpeeds(FLY_SPEED_MPS, FLY_BOOST_FACTOR, FLY_SLOW_SPEED_MPS);
  s.free.setFloor((x, z, fromY) => {
    if (!s.collision) return -Infinity;
    if (s.survey) {
      const beyond = signedSurveyDistance(surveyPackages[s.survey.id]!, x, z) > 0;
      const floor = surveyFlyFloor(s.survey.heightAt(x, z), beyond, fromY);
      if (floor !== null) return floor;
    }
    const terrain = s.collision.heightAt(x, z);
    const surface = s.surfaceIndex.heightAt(x, z);
    // The coarse terrain can sit above the river. Trust the loaded bed where we see it.
    const water = s.water?.surfaceAt(x, z) ?? null;
    const ground =
      surface !== null && water !== null && surface <= water
        ? surface
        : (s.water?.under?.(x, z, terrain) ?? terrain);
    return flyFloor({ ground, surface, deck: s.collision.deckAt(x, z) }, fromY);
  });
  // Touch flight cruises far slower so a small stick stays precise near buildings; holding the
  // on-screen boost brings it back to the desktop cruise.
  s.free.setTouchSpeeds(CITY_TOUCH_FLY_SPEED_MPS, CITY_TOUCH_FLY_BOOST_FACTOR);
  s.playerCamera = createPlayerCamera(scene);
  if (params.camera) s.playerCamera.setMode(params.camera);
  const near = nearbyTraffic(s);
  s.playerCamera.setNearbyCars((x, z, radius, visit) => {
    if (s.walkerOnRoad() && !s.buses?.aboard()) near(x, z, radius, visit);
  });
  if (!s.walk) scene.activeCamera = s.free.camera;

  // Look
  const initialQuality = s.resume?.quality ?? params.quality ?? s.autoQuality;
  const layers = createLayerControls(s, storage, location.search);
  s.layerControls = layers.controls;
  const { driving, panels, carRadio, port } = installControls(s, {
    storage,
    coarsePointer: hasCoarsePointer(),
    layersReady: () => s.layers !== null,
    // Show this launch's request without saving a URL override when another switch changes.
    getDiag: () => ({ ...diag, webgpu: backend.webgpu }),
    setDiag: (key, value) => {
      diag = { ...diag, [key]: value };
      saveDiagSettings(storage, diag);
      s.diagnostics?.setSettings(diag);
      if (key === 'speed') s.hud.setSpeedVisible(value);
      if (key === 'locate') locate.setEnabled(value);
      // The backend is chosen at start: a restart applies the switch.
      if (key === 'webgpu') {
        markWebGpuBoot(storage, null);
        history.replaceState(history.state, '', webGpuRestartUrl(location.href, value, storage));
        location.reload();
      }
    },
  });
  overlay.connect?.(port);
  s.zp = createZpLook({
    scene,
    lighting: s.lighting,
    enabled: params.zp,
    pages: params.pages,
    pageFeatures: s.pace?.features,
    quality: initialQuality,
    time: params.time,
    lamps: !params.pages,
    getWorld: () => s.world,
    onProblem: s.problem,
  });
  // Before any city material compiles: the headlights must be part of every shader from the start.
  const headlights =
    params.time === 'day' || params.pages
      ? null
      : createHeadlights(scene, params.time, () =>
          s.driveActive && s.drive ? s.drive.pose() : null,
        );
  s.quality = createQualityControl(
    engine,
    scene,
    () => s.world,
    initialQuality,
    quality => {
      cityArt(scene)?.setQuality(quality);
      if (!s.friends) s.traffic?.setCarLimit(TRAFFIC_LIMIT[quality]);
      // The quality switch re-applies the day grade's sky: paint the chosen hour again.
      if (s.worldSource) {
        s.lighting.setDay(isCityGraded(scene));
        applyCityTime(scene, s.lighting, params.time);
      }
      s.zp.setQuality(quality);
      s.pace?.applyPixels();
      // Shaders and pictures of the town are made for one level.
      if (s.city && quality !== s.city.quality) s.restart.now('інша якість', { quality });
    },
  );
  const diagnostics = createDiagnostics({
    engine,
    scene,
    getStats: () => collectStats(engine, scene, s.streamer?.stats()),
    getShaderErrors: () => shaderGuard.getErrors(),
    initial: diag,
    engineNote: created.note ?? s.classicReason,
    getTown: () => townRows(s),
    getMapVersion: () => s.worldSource?.packageVersion ?? null,
  });
  s.diagnostics = diagnostics;
  const locate = createLocate({
    scene,
    canvas,
    panel: document.getElementById('bell-diag') ?? document.body,
    isExcludedRoot: root =>
      (root.name ?? '').startsWith('player-body') ||
      root === s.drivenCar?.mesh ||
      root === s.helicopter?.root,
  });
  locate.setEnabled(diag.locate);

  if (!params.benchmark) s.stats = createPlayStats(s);
  const frame = createFrame(s, driving, panels);
  const ready = deferred();
  const worldComplete = deferred();
  installDebugApi(s, {
    frame,
    ready: ready.promise,
    worldComplete: worldComplete.promise,
    shaderGuard,
  });
  s.onDispose(() => {
    s.editor?.dispose();
    s.editor = null;
    diagnostics.dispose();
    locate.dispose();
    shaderGuard.dispose();
    s.drive?.setObstacles(null);
    s.traffic?.dispose();
    s.parkedCars?.dispose();
    s.surfaceIndex.clear();
    s.carLibrary?.dispose();
    s.pedestrians?.dispose();
    s.crossings?.dispose();
    s.traffic = s.parkedCars = s.carLibrary = s.pedestrians = s.crossings = null;
    s.zp.dispose();
    headlights?.dispose();
  });
  followWindowSize(s);
  if (!params.frozen && !params.benchmark) runLoop(s, frame);

  try {
    await loadCity(s, {
      earlyWorld,
      overlay,
      async seat() {
        if (!s.startingInCar) return;
        try {
          await driving.start();
        } finally {
          s.startingInCar = false;
        }
      },
      panels,
      initialLayers: layers.initial,
      renderOnce: () => frame.renderOnce(),
      onReady() {
        if (s.contextLost) return;
        trial?.ready();
        void friends?.start(s, driving);
        if (!params.benchmark) carRadio.begin();
        s.stats?.ready();
        ready.resolve();
      },
      onComplete: worldComplete.resolve,
    });
    if (params.benchmark) {
      const { runBenchmark } = await import('../benchmark/run');
      await ready.promise;
      await runBenchmark(s, frame, params.benchmark);
    }
  } catch (error) {
    if (s.contextLost) return;
    s.problem(`Не вдалося завантажити місто: ${error instanceof Error ? error.message : error}`);
    s.stats?.error('load');
    // The technical reason stays in the console; the child sees what to do.
    ready.reject(error);
    if (error instanceof ShaderStartupError) {
      showGraphicsError(overlay, backend.webgpu);
      s.dispose();
      engine.dispose();
    } else overlay.showError(LOAD_FAILED_TEXT, () => location.reload());
  }
}

/**
 * Collapsing Safari/Chrome toolbars fire visualViewport resize (not window resize), and a rotation
 * fires orientationchange. Bursts become one engine resize per frame.
 */
function followWindowSize(s: Session): void {
  let queued = false;
  const schedule = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      s.engine.resize();
    });
  };
  addEventListener('resize', schedule);
  addEventListener('orientationchange', schedule);
  window.visualViewport?.addEventListener('resize', schedule);
}

/** Render loop that pauses while the tab is hidden. */
function runLoop(s: Session, frame: Frame): void {
  let last = performance.now();
  const loop = (): void => {
    const now = performance.now();
    if (s.pace && !s.pace.due(now)) return;
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    s.pace?.begin();
    if (s.scene.activeCamera) frame.render(dt);
    s.pace?.end();
  };
  const sync = (): void => {
    if (document.hidden || s.contextLost) {
      s.engine.stopRenderLoop(loop);
      frame.reset();
    } else {
      last = performance.now();
      s.engine.runRenderLoop(loop);
    }
  };
  document.addEventListener('visibilitychange', sync);
  s.onDispose(() => {
    document.removeEventListener('visibilitychange', sync);
    s.engine.stopRenderLoop(loop);
  });
  sync();
}
