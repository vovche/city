// The town as pages: owns the GPU side, draws it inside the frame of Babylon.
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { Scene } from '@babylonjs/core/scene';
import { getHeightfieldState, heightfieldGroundAt } from '../city-heightfield';
import { FRAME, createFrameBlock, writeVec4 } from '../light/frame-block';
import { writeAir } from '../light/hour-light';
import { bakeLightMap, LIGHT_MAP_PIXELS } from '../light/light-map';
import { createNearSunMap } from '../light/near-sun-map';
import { createBufferPool } from './buffer-pool';
import { noteEvent } from './city-log';
import { layerMapUpdates, type CityContext, type SunView } from './city-layer';
import { createCityPass } from './city-pass';
import { coatDefines } from './coat-defines';
import type { CityRenderer, CityRendererOptions } from './city-renderer-api';
import { emptyMap } from './empty-map';
import type { GlProgram } from './gl-program';
import type { CoverView } from './ground/edge-map';
import { createGroundMaps } from './ground/ground-maps';
import { createLayerDecoder } from './layer-decoder';
import { openLayerWorkshop, type LayerWorkshop } from './layer-workshop';
import { createLookTable } from './look-table';
import { createMemoryLedger } from './memory-ledger';
import { createPageStore } from './page-store';
import { createPageView, readCamera } from './page-view';
import { SHOP_ROOMS } from './shop-sheet';
import { createRoadSpots } from './ground/road-spots';
import { createTrimLayer } from './architecture/trim-layer';
import { createPictureLayers, HOME_ROOMS } from './picture-layers';
import { createRendererHour } from './renderer-hour';
import { offerSavings, weighMaps } from './renderer-savings';
import { loadSurfaces } from './surface-library';
import { ARRAY_MAPS, passTextures, type OpenMap } from './texture-units';
import { createStreetReflection, localMapUpdates } from './street-reflection';
import { createUploadQueue } from './upload-queue';
import { snowDiscs } from '../snow';
import { seasonNow } from '../../season/state';

export type { CityRenderer, CityRendererOptions } from './city-renderer-api';

/** Seen from straight above only the level of a layer counts: depth between two of them. */
const ABOVE_LEVEL_M = 30;
/** Bytes per frame while the loading screen hides the frames. */
const LOADING_BYTES = 16 * 1024 * 1024;
/** Freed buffers are kept for this many frames of uploads: about two detailed tiles. */
const SPARE_FRAMES = 32;
/** What changes farther from the player is in none of the maps around them, m. */
const NEAR_M = 350;
/** The town grows out of the haze by this much per frame, m. */
const EDGE_STEP_M = 12;
/** Open country behind the town: farther than anybody sees, reached by this share more per frame. */
const OPEN_END_M = 1e6;
const OPENING = 0.02;
const LINK_LIMIT_MS = 30_000;
const LINK_POLL_MS = 5;

/** A program the driver refuses is the problem of its layer, which is taken out. */
const isLinked = (program: GlProgram): boolean => {
  try {
    return program.ready();
  } catch {
    return true;
  }
};

const glOf = (scene: Scene): WebGL2RenderingContext =>
  (scene.getEngine() as unknown as { _gl: WebGL2RenderingContext })._gl;

export async function createCityRenderer(options: CityRendererOptions): Promise<CityRenderer> {
  const checkContext = () => {
    if (options.graphicsLost?.aborted) throw options.graphicsLost.reason;
  };
  checkContext();
  const { scene, hour } = options;
  let sun = hour.towards;
  const engine = scene.getEngine() as Engine;
  const gl = glOf(scene);
  const raw = <T>(work: () => T): T => {
    const result = work();
    engine.wipeCaches(true);
    return result;
  };
  const decoder = createLayerDecoder();
  const sides = { colour: options.surfacePixels, pair: options.reliefPixels };
  const opening = openLayerWorkshop(gl, raw, sides, options.plainLayers, options.graphicsLost);
  const surfaces = await loadSurfaces(gl, raw, decoder, opening, sides, options.onProblem);
  checkContext();
  const pictures = createPictureLayers(gl, raw, options.root, decoder, opening, options.onProblem);
  const looks = createLookTable(gl, {
    surface: surfaces.surface,
    picture: pictures.layerOf,
    ...(!options.lean && { shopRooms: () => pictures.layerOf(SHOP_ROOMS) }),
  });
  const pool = createBufferPool(gl, options.uploadBytes * SPARE_FRAMES);
  const uploads = createUploadQueue(gl, pool, raw, LOADING_BYTES, options.graphicsLost);
  const memory = createMemoryLedger();
  const view = createPageView();
  /** Changes around the player: the maps around them are drawn anew for nothing else. */
  let changes = 0;
  let sunRevision = 0;
  const store = createPageStore(gl, {
    looks,
    pool,
    uploads,
    raw,
    onChange(box) {
      const [x, , z] = view.eye;
      const dx = Math.max(box[0]! - x!, 0, x! - box[3]!);
      const dz = Math.max(box[2]! - z!, 0, z! - box[5]!);
      if (dx * dx + dz * dz < NEAR_M ** 2) changes++;
    },
  });
  const frame = createFrameBlock(gl);
  // Materials of the game read the block as well, and may draw before the town does.
  raw(frame.bind);
  const street = options.lean
    ? null
    : raw(() => createStreetReflection(gl, frame, memory, options.features));
  let canvasSamples: number | undefined;
  const context: CityContext = {
    street,
    gl,
    // Plant layers are created with the canvas bound. Query it only at the first such use.
    get canvasSamples() {
      return (canvasSamples ??= gl.getParameter(gl.SAMPLES) as number);
    },
    engine,
    frame,
    raw,
    looks,
    lean: options.lean,
    scans: [
      ...surfaces.defines,
      ...coatDefines(surfaces),
      ...(options.lean ? [] : [`HOME_LAYER ${pictures.layerOf(HOME_ROOMS)}.0`]),
    ],
    uploads,
    memory,
    features: options.features,
    programs: [],
  };
  // The programs link while the map is on its way.
  const ground = raw(() => createGroundMaps(context, surfaces.surface, options.wet ?? 0));
  const { onProblem, show } = options;
  const pass = createCityPass(context, store, { ground, onProblem, show });
  const roadSpots = show ? undefined : createRoadSpots(context, pass.stats);
  if (roadSpots) pass.layers.push(roadSpots);
  await options.heightsReady;
  checkContext();
  if (!options.lean && !show) pass.layers.push(createTrimLayer(context, store, pass.stats));
  const field = getHeightfieldState(scene);
  if (!field) throw new Error('The map has no height map');
  const heights = field.texture.getInternalTexture()?._hardwareTexture?.underlyingResource as
    WebGLTexture | undefined;
  if (!heights) throw new Error('The height map is not on the GPU');
  const lightMap = bakeLightMap(gl, heights, field.meta, sun);
  let sunMapPixels = options.sunMapPixels;
  let sunMap = createNearSunMap(gl, sunMapPixels, sun);
  engine.wipeCaches(true);
  view.smallReach = options.smallReach;

  const { values } = frame;
  const hours = createRendererHour({
    gl,
    values,
    raw,
    hour,
    heights,
    meta: field.meta,
    lightMap,
    onSun(towards) {
      sun = towards;
      sunMap.setSun(towards);
      street?.changed();
      sunRevision++;
    },
  });
  values.set(
    [field.meta.x0, field.meta.z0, 1 / field.meta.width, field.meta.groundRange],
    FRAME.map,
  );
  values.set([options.smallReach, options.reliefReach, 1 / sunMapPixels, 0], FRAME.misc);
  let edge = 0;
  let isOpen = false;
  let playing = false;
  let started = false;
  let workshop: LayerWorkshop | null = null;
  void opening.then(opened => {
    workshop = opened;
    opened.queue.hurry = !started;
  });
  let hiddenLayers = 0;
  let passMs = 0;
  const drawn: (() => void)[] = [];
  const beforeBabylon = (): void => {
    for (const after of drawn) after();
  };

  const empty: Record<OpenMap, WebGLTexture> = {
    uLampMap: emptyMap(gl, 'uLampMap'),
    uGroundMap: emptyMap(gl, 'uGroundMap'),
    uSkyMap: emptyMap(gl, 'uSkyMap'),
    uShoreMap: emptyMap(gl, 'uShoreMap'),
    uRipples: emptyMap(gl, 'uRipples'),
    uNoiseMap: emptyMap(gl, 'uNoiseMap'),
    uLandMap: emptyMap(gl, 'uLandMap'),
    uStarMap: emptyMap(gl, 'uStarMap'),
  };
  const textures = passTextures(surfaces, pictures, {
    uLightMap: lightMap,
    uSunMap: sunMap.texture,
    uLooks: looks.texture,
    ...empty,
    ...(ground.noise ? { uNoiseMap: ground.noise } : {}),
  });
  weighMaps(memory, {
    pages: store.bytes,
    spare: pool.spareBytes,
    arrays: () => workshop?.bytes() ?? 0,
    heightPixels: field.meta.size,
    sunMapPixels: () => sunMapPixels,
  });
  offerSavings({
    options,
    values,
    view,
    resizeSunMap(pixels) {
      raw(() => sunMap.dispose());
      sunMapPixels = pixels;
      sunMap = raw(() => createNearSunMap(gl, pixels, sun));
      textures.uSunMap = sunMap.texture;
      values[FRAME.misc + 2] = 1 / pixels;
    },
  });

  const drawRear = (from: typeof view) => pass.drawRear(from, textures);
  const reflectStreet = (from: typeof view) => pass.drawReflection(from, textures);
  const localMap = localMapUpdates(
    layerMapUpdates(pass.layers, view, drawRear),
    () => street?.update(changes, reflectStreet) ?? false,
  );
  let paused = false;
  const groundUnder = (): number => heightfieldGroundAt(scene, view.eye[0]!, view.eye[2]!) ?? 0;
  const draw = scene.onBeforeDrawPhaseObservable.add(() => {
    const camera = scene.activeCamera;
    if (!camera) return;
    if (paused || !canDraw()) {
      // Babylon draws all the same: its shaders must not find the textures of a layer in the maps.
      if (drawn.length) raw(beforeBabylon);
      return;
    }
    const from = performance.now();
    readCamera(view, camera, engine.getRenderHeight());
    values.set(view.viewProjection, FRAME.viewProjection);
    values.set(sunMap.projection, FRAME.sunProjection);
    writeVec4(values, FRAME.eye, view.eye, (performance.now() / 1000) % 1000);
    writeAir(values, hours.air.hour, view.eye[1]! - groundUnder());
    values[FRAME.horizon + 3]! += hours.air.murk;
    writeVec4(values, FRAME.right, view.right, view.depthPerPixel);
    writeVec4(values, FRAME.up, view.up, hiddenLayers);
    values.set(snowDiscs, FRAME.snow);
    values[FRAME.season] = seasonNow.winter ? 1 : 0;
    frame.upload();
    pass.draw(view, textures);
    beforeBabylon();
    engine.wipeCaches(true);
    scene.resetCachedMaterial();
    passMs = performance.now() - from;
  });

  /** `ready` tells whoever waits why a program was refused; a frame only has to stay out of it. */
  function canDraw(): boolean {
    try {
      return pass.ready();
    } catch {
      return false;
    }
  }

  function drawSunMap(from: SunView): void {
    values.set(from.projection, FRAME.viewProjection);
    writeVec4(values, FRAME.eye, from.eye, 0);
    writeVec4(values, FRAME.up, view.up, hiddenLayers);
    frame.upload();
    pass.drawDepth(from);
  }

  function drawEdgeMap(from: CoverView): void {
    values.set(from.projection, FRAME.viewProjection);
    writeVec4(values, FRAME.eye, from.eye, 0);
    writeVec4(values, FRAME.right, [0, 0, 0], ABOVE_LEVEL_M);
    writeVec4(values, FRAME.up, [0, 1, 0], 0);
    frame.upload();
    pass.drawCover(from, looks.texture);
  }

  /** The haze gives way slowly when a far tile arrives, and closes fast when one is missing. */
  function moveEdge(): void {
    const now = values[FRAME.misc + 3]!;
    const wanted = isOpen ? OPEN_END_M : edge;
    const step = Math.min(
      Math.max(wanted - now, -EDGE_STEP_M * 8),
      isOpen ? EDGE_STEP_M + now * OPENING : EDGE_STEP_M,
    );
    values[FRAME.misc + 3] = Math.max(playing ? now + step : wanted, 1);
  }

  return {
    context,
    surfaces,
    roadSpots,
    add(layer) {
      pass.layers.push(layer);
      sunRevision++;
    },
    refreshSun: () => void sunRevision++,
    lightMap,
    lightMapPixels: LIGHT_MAP_PIXELS,
    setMap(name, texture) {
      textures[name] = texture;
    },
    bindMap(name, unit) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(ARRAY_MAPS.has(name) ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, textures[name]);
    },
    onDrawn: after => void drawn.push(after),
    put(page, wanted, onShown) {
      ground.learn(page.looks);
      return store.put(page, wanted, onShown);
    },
    remove: id => void store.remove(id),
    setEdge: distance => void (edge = distance),
    setWeather: hours.setWeather,
    setHour: hours.setHour,
    setTownHaze: hours.setTownHaze,
    prepareSun: hours.prepareSun,
    swapSun: hours.swapSun,
    onLightBaked: hours.onLightBaked,
    openEnd: () => void (isOpen = true),
    startPlay() {
      playing = true;
      uploads.bytesPerFrame = options.uploadBytes;
    },
    setHidden: store.setHidden,
    pageBytes: store.bytes,
    pages: store.shown,
    get stats() {
      return { ...pass.stats, bytes: store.bytes() + (workshop?.bytes() ?? 0), ms: passMs };
    },
    async ready() {
      const until = performance.now() + LINK_LIMIT_MS;
      const linked = (): boolean => pass.ready() && context.programs.every(isLinked);
      checkContext();
      while (!raw(linked) && performance.now() < until) {
        await new Promise(done => setTimeout(done, LINK_POLL_MS));
        checkContext();
      }
      if (!raw(pass.ready)) throw new Error('Шейдери міста не зібралися вчасно');
      if (workshop) workshop.queue.hurry = false;
      started = true;
      void surfaces.sharpen().then(() => {
        street?.changed();
        workshop?.report();
      });
    },
    prepareFrame() {
      uploads.step();
      hours.step();
      moveEdge();
      const camera = scene.activeCamera;
      if (paused || !camera || !canDraw()) return;
      camera.computeWorldMatrix();
      const from = performance.now();
      readCamera(view, camera, engine.getRenderHeight());
      const { eye, forward } = view;
      // One map per frame: together they would be felt.
      const sunDrawn = sunMap.update(
        eye,
        forward,
        groundUnder(),
        changes + sunRevision,
        drawSunMap,
      );
      const edgeDrawn = !sunDrawn && ground.update(eye, changes, drawEdgeMap);
      const mapName = sunDrawn ? 'sun map' : edgeDrawn ? 'edge map' : localMap();
      if (!mapName) return;
      noteEvent(mapName, performance.now() - from);
      engine.wipeCaches(true);
      scene.resetCachedMaterial();
    },
    setPaused(next) {
      paused = next;
    },
    setHiddenLayers(bits) {
      hiddenLayers = bits;
    },
    dispose() {
      scene.onBeforeDrawPhaseObservable.remove(draw);
      pass.disposeLayers();
      uploads.dispose();
      hours.dispose();
      store.dispose();
      decoder.dispose();
      void opening.then(({ dispose }) => dispose());
      pool.dispose();
      surfaces.dispose();
      pictures.dispose();
      sunMap.dispose();
      ground.dispose();
      street?.dispose();
      frame.dispose();
      gl.deleteTexture(lightMap);
      gl.deleteTexture(looks.texture);
      for (const texture of Object.values(empty)) gl.deleteTexture(texture);
    },
  };
}
