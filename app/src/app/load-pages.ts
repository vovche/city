// Loads the town as pages behind the loading screen and starts the chosen mode. Everything that
// can run side by side does: downloads, shader links, the packing of the first tiles.
import { cityStart } from '../drive/city-places';
import { setIceWater } from '../season/ice';
import { createNearProbe } from '../drive/drive';
import { createWaterField } from '../drive/water-field';
import { isCityGraded, setCityGradeAllowed } from '../render/classic-look';
import { pagePostBytes } from '../render/zp-postprocess';
import { installBabylonLight } from '../render/light/babylon-light';
import { SHOW_MODES } from '../render/city/city-pass';
import { markStart, recentEvents, startSteps } from '../render/city/city-log';
import { createCityRenderer } from '../render/city/city-renderer';
import { setupCityHeightfield } from '../render/heightfield-plugin';
import { attachLayers } from '../render/layers';
import { SKY_HOURS } from '../render/light/sky-model';
import { applyCityTime } from '../render/okh-art/city-time';
import type { Quality } from '../render/quality-levels';
import type { WorldChunk, WorldSource } from '../render/world';
import { cityWaterBed, startCityDownloads } from './city-downloads';
import { ensureCityGround } from './city-ground';
import { loadCrossings, optional, startPedestrians, startTraffic } from './city-life';
import type { LoadCityOptions } from './load-city';
import { createPageCity, createPageWorld, type PageCity } from './page-city';
import { createPageFocus } from './page-focus';
import { addPageLayers } from './page-layers';
import { PAGE_REACH, tileBounds, type PageFocus } from './page-policy';
import { createPageStreamer, type PageStreamer } from './page-streamer';
import { endTrial, isGpuLost } from './page-support';
import { createPageTiles, firstPages, START_VIEW_M } from './page-tiles';
import { tabStorage } from './restart';
import { CITY_ROOT, type Session } from './session';
import { TOWN } from './town';
import { resolveWorldSource } from './world-source';

interface LevelLook {
  sunMapPixels: number;
  smallReach: number;
  reliefReach: number;
}
const LOOK: Record<Quality, LevelLook> = {
  low: { sunMapPixels: 1024, smallReach: 250, reliefReach: 35 },
  medium: { sunMapPixels: 2048, smallReach: 500, reliefReach: 70 },
  high: { sunMapPixels: 2048, smallReach: 600, reliefReach: 90 },
};
/** Without the tile under the player there is no game: a slow line may take its time, ms. */
const FIRST_TILE_LIMIT_MS = 120_000;
/** Time to wait for the rest of the starting view after the tile under the player, ms. */
const START_LIMIT_MS = 6000;
const STILL = { height: 0, vx: 0, vz: 0, lookX: 0, lookZ: 0 };
/** Cars and people that need longer join a town that is already on screen, ms. */
const LIFE_LIMIT_MS = 1500;
/** A tab that lives this long with the town on screen has room for it. */
const TRIAL_MS = 20_000;

const townTiles = (chunks: readonly WorldChunk[]) =>
  chunks.map(chunk => ({ id: chunk.id, bounds: tileBounds(chunk) }));

function applyHour(s: Session): void {
  setCityGradeAllowed(s.scene, s.quality.get() !== 'low');
  s.quality.set(s.quality.get());
  s.lighting.setDay(isCityGraded(s.scene));
  applyCityTime(s.scene, s.lighting, s.params.time);
}

export async function loadPages(
  s: Session,
  options: LoadCityOptions,
  flyStart: Parameters<Session['free']['set']>[0],
): Promise<void> {
  const { scene, params } = s;
  const { overlay } = options;
  markStart('loader');
  /** The page is on its way out: nobody must go on, and nobody needs an error screen. */
  const goClassic = (error: unknown): Promise<never> => {
    // `followLostContext` starts the page again when the graphics card comes back.
    if (!s.contextLost && !isGpuLost(s.engine)) s.restart.classic(String(error));
    return new Promise(() => undefined);
  };
  const preview = import.meta.env?.DEV;
  // First in the queue of the browser: every tile waits for the list of tiles.
  const sourceComing = resolveWorldSource(options.earlyWorld);
  // Only a development server can answer with another package than the published one.
  if (!preview) startCityDownloads(CITY_ROOT, { trees: false });
  if (preview) s.cityRoot = (await sourceComing).source.cityRoot;
  s.water ??= createWaterField();
  setIceWater((x, z) => s.water?.surfaceAt(x, z) ?? null);
  s.layers = attachLayers(scene, { initial: options.initialLayers });
  s.settings.update();
  s.zp.prepare();
  // The forest of the pages loads behind the game; until then no tree stands anywhere.
  s.zp.setForest(() => []);
  applyHour(s);
  const level = s.quality.get();
  const light = installBabylonLight(scene, level === 'low');
  const show = SHOW_MODES.find(mode => params.debug.has(mode));
  const rendererComing = createCityRenderer({
    scene,
    graphicsLost: s.graphicsLost.signal,
    root: s.cityRoot,
    townSurfaces: TOWN.surfaces,
    hour: SKY_HOURS[params.time],
    surfacePixels: s.pace!.tier.surfacePixels,
    reliefPixels: s.pace!.tier.reliefPixels,
    ...LOOK[level],
    lean: level === 'low',
    heightsReady: setupCityHeightfield(
      scene,
      s.lighting.sun,
      s.cityRoot + '/heightfield.json',
    ).then(() => markStart('height map')),
    features: s.pace!.features,
    uploadBytes: s.pace!.tier.uploadBytes,
    plainLayers: params.debug.has('plain'),
    wet: params.debug.has('wet') ? 1 : 0,
    show,
    onProblem: message => console.warn(message),
  });
  // Both are awaited below; a failure in one must not go unheard while the other is awaited.
  rendererComing.catch(() => undefined);
  const { source, cityPackage } = await sourceComing;
  if (s.contextLost) return;
  s.worldSource = source;
  s.cityRoot = source.cityRoot;
  markStart('source');
  void cityWaterBed(s);
  const spawn = s.resume ?? params.at ?? cityStart(source.json.spawn, params.startInCar);
  const start = { ...STILL, x: spawn.x, z: spawn.z };
  const chunks = source.chunks ?? [];
  const tiles = createPageTiles(
    chunks,
    () => s.restart.classic('фоновий потік міста двічі впав'),
    level !== 'low' && !show,
    s.pace!.tier,
  );
  const lost = s.graphicsLost.signal;
  lost.addEventListener('abort', tiles.dispose, { once: true });
  s.onDispose(() => lost.removeEventListener('abort', tiles.dispose));
  // The flying camera and a multiplayer spawn can start elsewhere.
  tiles.ahead(
    firstPages(townTiles(chunks), start, PAGE_REACH[level], tiles.workers, s.walk && !s.friends),
  );
  overlay.setStage('world', 0.3);
  const world = createPageWorld(source);
  s.world = world;
  const looked = s.zp.onWorldLoaded(world, source);

  const renderer = await rendererComing.catch(goClassic);
  if (s.contextLost) return;
  light.join(renderer);
  renderer.context.memory.add('maps', 'контактні тіні й колір', () =>
    s.zp.state().postProcess
      ? pagePostBytes(s.engine.getRenderWidth(true), s.engine.getRenderHeight(true))
      : 0,
  );
  const city = (s.city = createPageCity(s, world, tiles, renderer));
  s.onDispose(() => city.dispose());
  Object.assign(globalThis, {
    __city: { events: recentEvents, steps: startSteps, renderer, pace: s.pace },
  });
  markStart('renderer');
  overlay.setStage('world', 0.6);
  await addPageLayers(s, city, source, cityPackage.manifest);
  if (s.contextLost) return;
  markStart('layers');

  s.playerCamera.setHeight(source.json.player.height);
  s.free.set(s.resume?.pose ?? params.freecam ?? flyStart);
  const streamer = followPlayer(s, source, city, start, options.onComplete);
  const { walker } = await ensureCityGround(s);
  markStart('drive data');
  overlay.setStage('world', 0.75);
  const at = (!s.resume && s.friends?.spawn(s, spawn)) || spawn;
  walker.place(at.x, at.z, at.yaw);
  s.snapToWalker();
  s.input.setLook(at.yaw, 0);
  await looked;
  if (s.contextLost) return;
  applyHour(s);
  await streamer.around(0, FIRST_TILE_LIMIT_MS);
  markStart('tile under the player');
  overlay.setStage('world', 0.9);
  await streamer.around(START_VIEW_M, START_LIMIT_MS);
  if (s.contextLost) return;
  // A distant survey start has no Okhtyrka pages in range. Require actual ground there too.
  if (!world.chunkVariants.size) {
    const focus = s.walk ? at : s.free.get();
    if (!s.survey || (await s.survey.prepare(focus.x, focus.z)) === null)
      throw new Error('Перша плитка міста');
    if (s.contextLost) return;
  }
  markStart('town around');
  overlay.setStage('world', 1);
  overlay.setStage('city', 0.6);
  await renderer.ready().catch(goClassic);
  markStart('surfaces and programs');

  optional('traffic', () => startTraffic(s));
  optional('pedestrians', () => startPedestrians(s));
  const seated = options.seat();
  options.panels.open();
  const complete = options.renderOnce();
  await Promise.race([complete, new Promise(done => setTimeout(done, LIFE_LIMIT_MS))]);
  if (s.contextLost) return;
  markStart('first picture');
  renderer.startPlay();
  setTimeout(() => endTrial(tabStorage()), TRIAL_MS);
  overlay.hideLoading();
  // Never record the temporary walker under the overlay or while the starting car streams in.
  void seated.then(() => s.replays?.begin());
  void complete.then(() => {
    markStart('cars and people');
    options.onReady();
  });
  void loadCrossings(s);
}

/** Asks for tiles from the first moment on; until the player stands there, around his start. */
function followPlayer(
  s: Session,
  source: WorldSource,
  city: PageCity,
  start: PageFocus,
  onComplete: () => void,
): PageStreamer {
  const chunks = source.chunks ?? [];
  const { chunkVariants } = s.world!;
  const { renderer } = city;
  const focus = createPageFocus(s);
  const streamer = createPageStreamer({
    tiles: townTiles(chunks),
    shown: chunkVariants,
    focus: () => focus() ?? start,
    reach: () => PAGE_REACH[city.quality],
    load: city.load,
    unload: city.unload,
    bytes: renderer.pageBytes,
    limitBytes: s.pace!.tier.pagesMb * 1024 * 1024,
    parallel: city.parallel,
    onEdge: renderer.setEdge,
    onComplete,
  });
  s.streamer = streamer;
  const lost = s.graphicsLost.signal;
  lost.addEventListener('abort', streamer.stop, { once: true });
  s.onDispose(() => {
    lost.removeEventListener('abort', streamer.stop);
    streamer.stop();
  });
  s.nearProbe = createNearProbe(chunks, chunkVariants);
  s.collision?.setNearProbe(s.nearProbe);
  s.drive?.setNearProbe(s.nearProbe);
  streamer.start();
  return streamer;
}
