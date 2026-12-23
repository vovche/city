// Loads the map behind the loading screen, starts the chosen mode, then streams the rest.
import type { BuildMode } from '../build/editor-types';
import {
  applyClassicLook,
  CITY_GRADE,
  isCityGraded,
  setCityGradeAllowed,
} from '../render/classic-look';
import { setupCityHeightfield } from '../render/heightfield-plugin';
import { createHorizon, readHorizon } from '../render/horizon';
import { attachLayers, type LayerState } from '../render/layers';
import { applyCityTime } from '../render/okh-art/city-time';
import { createCityDetails } from '../render/okh-art/details';
import { createCityModels } from '../render/okh-art/models';
import { installCityArt } from '../render/okh-art/textures';
import { mergeOutdoorBatches } from '../render/outdoor-batches';
import { warmupMaterials } from '../render/warmup';
import { loadWorld } from '../render/world';
import type { Overlay } from '../ui/overlay';
import { disposeBakedCar, takeBakedCars } from './baked-cars';
import { startCityDownloads } from './city-downloads';
import { ensureCityGround } from './city-ground';
import { loadCrossings, optional, startPedestrians, startTraffic } from './city-life';
import type { Driving } from './driving';
import type { Panels } from './panels';
import { CITY_ROOT, type Session } from './session';
import { startStreaming } from './streaming';
import { resolveWorldSource } from './world-source';

/** Sun and sky while the city grade is off (low quality). */
const PLAIN_SUN_INTENSITY = 0.9;
const PLAIN_SKY_INTENSITY = 0.55;
/** Where the fly page and the editor start: above the centre, looking down at it. */
const FLY_START = { x: 580, y: 480, z: 1250, yaw: 0, pitch: -0.38 };

export interface LoadCityOptions {
  overlay: Overlay;
  driving: Driving;
  panels: Panels;
  initialLayers: LayerState;
  renderOnce(): Promise<void>;
  /** The first frame is on screen. */
  onReady(): void;
  /** The first ring of tiles is in memory. */
  onComplete(): void;
}

function openEditor(
  s: Session,
  source: Awaited<ReturnType<typeof resolveWorldSource>>,
): Promise<BuildMode> {
  const { layers } = s;
  return import('../build/build-mode')
    .then(({ createBuildMode }) =>
      createBuildMode({
        scene: s.scene,
        visibility: layers
          ? {
              get: () => layers.get(),
              set: (id, on) => s.layerControls.set(id, on),
              onChange: listener => layers.onChange(listener),
            }
          : undefined,
        canvas: s.canvas,
        worldHash: source.source.hash,
        world: source.source.json,
        driveUrl: s.cityRoot + '/drive.json',
        cityPackage: source.cityPackage,
      }),
    )
    .then(mode => (s.editor = mode));
}

/** Sun, sky and horizon of the chosen hour; quality must have been applied before. */
function lightCity(s: Session, horizonData: unknown): void {
  const { scene, lighting } = s;
  const graded = isCityGraded(scene);
  lighting.sun.intensity = graded ? CITY_GRADE.sunIntensity : PLAIN_SUN_INTENSITY;
  lighting.hemi.intensity = graded ? CITY_GRADE.hemiIntensity : PLAIN_SKY_INTENSITY;
  // A lower afternoon sun (~35°) gives shadows long enough to tell where it stands.
  if (graded) lighting.sun.direction.copyFromFloats(...CITY_GRADE.sunDirection).normalize();
  applyCityTime(scene, lighting, s.params.time);
  // Beyond the map the border heights continue into the fog instead of ending in the sky.
  const horizon = readHorizon(horizonData);
  if (horizon) createHorizon(scene, horizon);
}

export async function loadCity(s: Session, options: LoadCityOptions): Promise<void> {
  const { scene, params } = s;
  const { overlay } = options;
  const downloads = { trees: params.zp };
  // Only a development server can answer with another package than the published one.
  if (!import.meta.env?.DEV) startCityDownloads(CITY_ROOT, downloads);
  const resolved = await resolveWorldSource();
  const { source } = resolved;
  s.worldSource = source;
  s.cityRoot = source.cityRoot;
  startCityDownloads(s.cityRoot, downloads);
  // City art loads beside the world; quality may change before the catalog answers.
  const artLoading = installCityArt(scene, s.quality.get()).then(art => {
    art?.setQuality(s.quality.get());
    return art;
  });
  s.layers = attachLayers(scene, { initial: options.initialLayers });
  s.settings.update();
  // City shadows/AO from the height map; no map in the package leaves the look off.
  await setupCityHeightfield(scene, s.lighting.sun, s.cityRoot + '/heightfield.json');
  const editorOpening = params.mode === 'build' ? openEditor(s, resolved) : null;

  const world = await loadWorld(
    scene,
    source,
    fraction => {
      overlay.setStage('world', fraction);
      // All bytes are here: what remains is building the city.
      if (fraction >= 1) overlay.setStage('city', 0);
    },
    s.problem,
    { binaryTiles: params.binaryTiles, workerBinaryTiles: params.workerBinaryTiles },
  );
  s.world = world;
  overlay.setStage('city', 0.5);
  // Surfaces must know the catalog before the first classic or batch conversion.
  const art = await artLoading;
  s.zp.prepare();
  // Known before the first conversion: surfaces prepared for the grade and then stripped of it
  // would keep a second shader variant for good.
  setCityGradeAllowed(scene, s.quality.get() !== 'low');
  applyClassicLook(scene, world);
  await s.zp.onWorldLoaded(world, source);
  takeBakedCars(world).forEach(disposeBakedCar);
  const { merged, batches, kept } = mergeOutdoorBatches(scene, world);
  console.info(`outdoor: merged ${merged} meshes into ${batches} batches, kept ${kept}`);
  // Batching replaced some meshes of the spawn tile: register everything the world holds now,
  // which at this point is exactly that one tile.
  world.registerChunkMeshes(source.spawnChunkId, world.staticMeshes);
  if (art && !scene.isDisposed) {
    const models = createCityModels(scene, art, () => s.world, params.time);
    const details = createCityDetails(scene, art, () => s.world);
    s.onDispose(() => {
      models?.dispose();
      details?.dispose();
    });
  }
  overlay.setStage('city', 0.85);

  s.playerCamera.setHeight(source.json.player.height);
  s.free.set(params.freecam ?? FLY_START);
  s.quality.set(s.quality.get());
  lightCity(s, source.json.horizon);

  const { spawn } = source.json;
  const { walker } = await ensureCityGround(s);
  walker.place(spawn.x, spawn.z, spawn.yaw);
  s.snapToWalker();
  s.input.setLook(spawn.yaw, 0);
  optional('traffic', () => startTraffic(s));
  optional('pedestrians', () => startPedestrians(s));
  if (params.startInCar) void options.driving.start();
  options.panels.open();
  console.info(`world: okhtyrka ${source.hash ?? ''}`);

  // WebGL compiles every material permutation in the user's driver. Do it under the overlay so
  // the first interactive seconds are already smooth instead of compiling on first draw.
  overlay.setStage('city', 0.95);
  await warmupMaterials(scene, world.staticMeshes);
  await options.renderOnce();
  overlay.hideLoading();
  options.onReady();

  if (params.debug.has('colliders')) {
    void import('../drive/collider-overlay')
      .then(({ createColliderOverlay }) => createColliderOverlay(scene, s.cityRoot + '/drive.json'))
      .catch((error: unknown) => console.warn(`colliders: ${String(error)}`));
  }
  void loadCrossings(s);
  const streamer = startStreaming(s, world, source, options.onComplete);
  if (import.meta.env?.DEV && editorOpening) {
    void Promise.all([editorOpening, import('./bake-session')])
      .then(([mode, { connectBakeSession }]) => {
        if (scene.isDisposed || s.editor !== mode) return;
        connectBakeSession(s, mode, world, source, streamer);
      })
      .catch(error => s.problem('Локальний перегляд · ' + String(error)));
  }
}
