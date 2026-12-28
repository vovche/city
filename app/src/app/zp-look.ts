// ZP rendering upgrade wiring: post-process (SSAO / water SSR / bloom / vignette), street
// reflection probe, PBR ground detail, window room atlas, volumetric trees (manifest or
// runtime legacy replacement) and the static cascaded-shadow cache. `?zp=0` disables it all.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { Scene } from '@babylonjs/core/scene';
import { ensureCitySky, getCitySkyState } from '../render/city-sky';
import { createSkyEnvironment, type SkyEnvironment } from '../render/pbr-env';
import { getGroundPbrTextures, type GroundPbrTextures } from '../render/city-ground-pbr';
import { refreshHeightfieldSurfaces } from '../render/heightfield-plugin';
import type { Lighting } from '../render/lighting';
import type { CityTime } from '../render/okh-art/city-time';
import type { FeatureList } from '../render/pace/features';
import type { Quality } from '../render/quality-levels';
import { createStreetProbe, getWindowRoomAtlas, type StreetProbe } from '../render/street-probe';
import { setWaterSsrMaskEnabled } from '../render/water-plugin';
import { isWindowNight, setWindowRoomAtlas, setWindowRoomAtlasMix } from '../render/window-plugin';
import { didTileWorkThisFrame } from '../render/tile-budget';
import type { LoadedWorld, WorldSource } from '../render/world';
import { registerZpGroundPlugin, setZpGroundState } from '../render/zp-ground-plugin';
import { createZpPostProcess, type ZpPostProcess } from '../render/zp-postprocess';
import { createStreetLamps, LAMP_LEVEL, type StreetLamps } from '../render/lamps/street-lamps';
import { createSunShadows, type SunShadows } from '../render/sun/sun-shadows';
import { createZpTreeManager, type ZpTreeManager } from './zp-trees';

export interface ZpFeatures {
  postProcess: boolean;
  waterSsr: boolean;
  probe: boolean;
  ground: boolean;
  windowAtlas: boolean;
  trees: boolean;
  shadows: boolean;
}

const ALL_OFF: ZpFeatures = {
  postProcess: false,
  waterSsr: false,
  probe: false,
  ground: false,
  windowAtlas: false,
  trees: false,
  shadows: false,
};

/** Feature gates by quality; medium keeps the cheap material/tree/shadow work only. */
export function zpFeatures(enabled: boolean, quality: Quality): ZpFeatures {
  if (!enabled) return ALL_OFF;
  if (quality === 'low') return { ...ALL_OFF, trees: true };
  if (quality === 'medium') {
    return {
      postProcess: false,
      waterSsr: false,
      probe: false,
      ground: true,
      windowAtlas: true,
      trees: true,
      shadows: true,
    };
  }
  return {
    postProcess: true,
    waterSsr: true,
    probe: true,
    ground: true,
    windowAtlas: true,
    trees: true,
    shadows: true,
  };
}

const GROUND_STRENGTH: Record<Quality, number> = { low: 0, medium: 0.34, high: 0.52 };
const WINDOW_ATLAS_MIX: Record<Quality, number> = { low: 0, medium: 0.85, high: 1 };
const PROBE_ENV_INTENSITY = 0.38;
const CITY_ENV_INTENSITY = { day: 0.52, dusk: 0.3, night: 0.14 };
/** The street probe refreshes at walking/parked speed; fast driving/flying skips cube captures. */
const PROBE_SETTLED_SPEED_MPS = 2;

/** What the renderer of the pages does by itself. */
const PAGES_NEED_NONE = ['ssr', 'probe', 'ground', 'atlas', 'shadows'];

export interface ZpLookOptions {
  scene: Scene;
  lighting: Lighting;
  /** false for `?zp=0`: every ZP hook is skipped, leaving the main look untouched. */
  enabled: boolean;
  quality: Quality;
  /** The town is drawn by render/city: nothing here has a mesh to work on. */
  pages?: boolean;
  pageFeatures?: FeatureList;
  /** City hour (`?time=`), day when absent. */
  time?: CityTime;
  /** False where something else lights the street lamps (render/city/night). */
  lamps?: boolean;
  getWorld: () => LoadedWorld | null;
  onProblem?: (message: string) => void;
}

export interface ZpLook {
  /** Called after the world source is known and before applyClassicLook registers materials. */
  prepare(): void;
  /** Called after applyClassicLook and before the first outdoor merge. */
  onWorldLoaded(world: LoadedWorld, source: WorldSource | null): Promise<void>;
  stageTrees?(
    world: LoadedWorld,
    source: WorldSource,
  ): Promise<{ commit(): void; discard(): void } | undefined>;
  /**
   * City publication passes merged owners synchronously and may receive an immediate rollback callback.
   */
  onChunkMeshes(
    world: LoadedWorld,
    meshes: readonly AbstractMesh[],
    chunkId?: string,
  ): void | (() => void);
  setQuality(q: Quality): void;
  /** Another hour, live: the sky that shiny things mirror. */
  setTime(time: CityTime): void;
  /** Trees that stand in a rectangle, see `ZpTreeManager`. */
  treesInBox: ZpTreeManager['treesInBox'];
  /** Somebody else draws the trees and knows where they stand; before `onWorldLoaded`. */
  setForest(treesInBox: ZpTreeManager['treesInBox']): void;
  update(): void;
  state(): {
    supported: boolean;
    mode: 'off' | 'manifest' | 'runtime';
    features: ZpFeatures;
    trees: number;
    probeReady: boolean;
    probeCaptures: number;
    postProcess: boolean;
  };
  dispose(): void;
}

export function createZpLook(options: ZpLookOptions): ZpLook {
  const { scene, lighting, enabled, getWorld } = options;
  let quality: Quality = options.quality;
  let time: CityTime = options.time ?? 'day';
  let supported = false;
  let features: ZpFeatures = ALL_OFF;
  let disposed = false;
  let postProcess: ZpPostProcess | null = null;
  let probe: StreetProbe | null = null;
  let groundTextures: GroundPbrTextures | null = null;
  let trees: ZpTreeManager | null = null;
  let forest: ZpTreeManager['treesInBox'] | null = null;
  let sunShadows: SunShadows | null = null;
  let lamps: StreetLamps | null = null;
  let lastCamera: Camera | null = null;
  let lastNight = false;
  let probeSourceCount = -1;
  let probeSourceRevision = -1;
  let probeMeshRevision = -1;
  let probeWorld: LoadedWorld | null = null;
  let probeSourceArray: readonly AbstractMesh[] | undefined;
  let probeSourceMeshes: AbstractMesh[] = [];
  let probeSky: AbstractMesh | undefined;
  let cityPublishFrame = -1;
  let previousEnvironment: typeof scene.environmentTexture = null;
  let previousEnvIntensity = scene.environmentIntensity;
  let environmentTaken = false;
  let lastProbeTime = 0;
  let lastProbeX = Number.NaN;
  let lastProbeZ = Number.NaN;
  let probeCaptures = 0;
  let fallbackEnvironment: SkyEnvironment | null = null;
  const debugOff = new Set(
    (options.pages ? PAGES_NEED_NONE : []).concat(
      (typeof location !== 'undefined'
        ? (new URLSearchParams(location.search).get('zpOff') ?? '')
        : ''
      )
        .split(',')
        .map(value => value.trim())
        .filter(Boolean),
    ),
  );

  const restoreEnvironment = (): void => {
    if (!environmentTaken) return;
    environmentTaken = false;
    scene.environmentTexture = previousEnvironment;
    scene.environmentIntensity = previousEnvIntensity;
  };

  const applyPostProcess = (): void => {
    if (features.postProcess) {
      if (!postProcess)
        postProcess = createZpPostProcess(scene, scene.activeCamera, quality, options.pageFeatures);
      else postProcess.setQuality(quality);
      postProcess.setWaterSsrEnabled(features.waterSsr);
      postProcess.attachCamera(scene.activeCamera);
      lastCamera = scene.activeCamera;
      // A pass created by a live quality change must start at the current hour.
      lastNight = options.pages ? time !== 'day' : isWindowNight(scene);
      postProcess.setNight(lastNight);
    } else if (postProcess) {
      postProcess.setQuality('low');
    }
    setWaterSsrMaskEnabled(scene, features.waterSsr && postProcess?.isEnabled() === true);
  };

  const resetProbeSources = (): void => {
    probeSourceCount = -1;
    probeSourceRevision = -1;
    probeMeshRevision = -1;
    probeWorld = null;
    probeSourceArray = undefined;
    probeSourceMeshes = [];
    probeSky = undefined;
    cityPublishFrame = -1;
  };

  const applyFeatures = (): void => {
    features = supported && enabled ? zpFeatures(true, quality) : ALL_OFF;
    if (debugOff.has('post')) features = { ...features, postProcess: false, waterSsr: false };
    if (debugOff.has('ssr')) features = { ...features, waterSsr: false };
    if (debugOff.has('probe')) features = { ...features, probe: false };
    if (debugOff.has('ground')) features = { ...features, ground: false };
    if (debugOff.has('atlas')) features = { ...features, windowAtlas: false };
    if (debugOff.has('trees')) features = { ...features, trees: false, shadows: false };
    if (debugOff.has('shadows')) features = { ...features, shadows: false };
    if (!supported || !enabled) return;
    applyPostProcess();
    if (features.ground && !groundTextures && scene.getEngine()) {
      groundTextures = getGroundPbrTextures(scene);
    }
    setZpGroundState(scene, groundTextures, GROUND_STRENGTH[quality]);
    setWindowRoomAtlasMix(scene, features.windowAtlas ? WINDOW_ATLAS_MIX[quality] : 0);
    if (features.probe) {
      if (!probe) probe = createStreetProbe(scene);
      probe.setEnabled(true);
    } else if (probe) {
      probe.setEnabled(false);
      restoreEnvironment();
      resetProbeSources();
    }
    sunShadows ??= createSunShadows(scene, lighting.sun);
    const shadowsChanged = sunShadows.setQuality(features.shadows ? quality : 'low');
    lamps ??= createStreetLamps(scene);
    const lampsChanged = lamps.setLevel(
      quality === 'low' || options.lamps === false ? 0 : LAMP_LEVEL[time],
    );
    if (shadowsChanged || lampsChanged)
      getWorld()?.reconfigure(() => refreshHeightfieldSurfaces(scene));
    trees?.setQuality(quality);
  };

  const refreshProbeSources = (world: LoadedWorld, stationary: boolean): boolean => {
    if (!probe || !features.probe) return false;
    const staticMeshes = world.staticMeshes;
    const revisionChanged = probeSourceRevision !== world.outdoorRevision;
    const countChanged = probeSourceCount !== staticMeshes.length;
    // ZP updates before classic-look's first before-render callback. Include the
    // configured dome in that very first cube, even while the loading overlay is up.
    const skyState = getCitySkyState(scene);
    const sky = skyState ? ensureCitySky(scene) : undefined;
    const worldChanged = probeWorld !== world;
    const meshesChanged = probeMeshRevision !== world.meshRevision;
    const published =
      worldChanged ||
      countChanged ||
      revisionChanged ||
      meshesChanged ||
      staticMeshes !== probeSourceArray;
    // The loader publishes through the revisions or replaces the array. Check for
    // unsignalled in-place edits at rest, where they could leave the cube stale.
    const sourcesChanged =
      published ||
      (stationary && staticMeshes.some((mesh, index) => mesh !== probeSourceMeshes[index]));
    if (probeWorld && sourcesChanged) cityPublishFrame = scene.getFrameId();
    const liveSky = sky && !sky.isDisposed() ? sky : undefined;
    const skyArrived = liveSky !== undefined && liveSky !== probeSky;
    if (!sourcesChanged && liveSky === probeSky) return false;
    if (sourcesChanged) {
      probeWorld = world;
      probeMeshRevision = world.meshRevision;
      probeSourceArray = staticMeshes;
      probeSourceMeshes = staticMeshes.slice();
    }
    probeSky = liveSky;
    probeSourceCount = staticMeshes.length;
    probeSourceRevision = world.outdoorRevision;
    const sources: AbstractMesh[] = [];
    for (const mesh of staticMeshes) {
      const materialName = mesh.material?.name ?? '';
      if (materialName === 'water' || materialName === 'region_water') continue;
      sources.push(mesh);
    }
    if (sky) sources.push(sky);
    probe.setSourceMeshes(sources);
    return skyArrived;
  };

  const update = (): void => {
    if (disposed || !enabled || !supported) return;
    const camera = scene.activeCamera;
    const pos = camera?.globalPosition ?? camera?.position;
    if (!pos) return;
    const night = options.pages ? time !== 'day' : isWindowNight(scene);
    if (postProcess) {
      if (camera !== lastCamera) {
        postProcess.attachCamera(camera);
        lastCamera = camera;
      }
      if (night !== lastNight) {
        postProcess.setNight(night);
        lastNight = night;
      }
      setWaterSsrMaskEnabled(scene, features.waterSsr && postProcess.isEnabled());
    }
    if (probe && features.probe) {
      const world = getWorld();
      const now = performance.now();
      let speed = 0;
      if (Number.isFinite(lastProbeX) && now > lastProbeTime) {
        speed = Math.hypot(pos.x - lastProbeX, pos.z - lastProbeZ) / ((now - lastProbeTime) / 1000);
      }
      lastProbeTime = now;
      lastProbeX = pos.x;
      lastProbeZ = pos.z;
      const settled = speed <= PROBE_SETTLED_SPEED_MPS;
      const skyArrived = world ? refreshProbeSources(world, speed === 0) : false;
      const defer = cityPublishFrame === scene.getFrameId() || didTileWorkThisFrame(scene);
      if (probe.update(pos, night, settled, skyArrived, defer)) {
        probeCaptures++;
      }
      const texture = probe.getTexture();
      if (texture) {
        if (!environmentTaken) {
          previousEnvironment = scene.environmentTexture;
          previousEnvIntensity = scene.environmentIntensity;
          environmentTaken = true;
        }
        if (scene.environmentTexture !== texture) scene.environmentTexture = texture;
        if (scene.environmentIntensity !== PROBE_ENV_INTENSITY) {
          scene.environmentIntensity = PROBE_ENV_INTENSITY;
        }
      }
    }
    trees?.updateCamera(pos.x, pos.z);
    sunShadows?.update(pos);
    lamps?.update(pos);
  };

  const look: ZpLook = {
    prepare(): void {
      if (!enabled || disposed) return;
      supported = true;
      registerZpGroundPlugin();
      // A quality change can enable classic windows later. Pages never sample this texture.
      if (!debugOff.has('atlas')) setWindowRoomAtlas(scene, getWindowRoomAtlas(scene));
      setZpGroundState(scene, null, 0);
      applyFeatures();
    },

    async onWorldLoaded(world, source): Promise<void> {
      if (disposed || !enabled) return;
      if (!supported) this.prepare();
      // Pre-bind a sky IBL before the PBR tree shaders first compile so replacing it with the
      // street probe cube later never forces a second shader compile.
      if (!fallbackEnvironment) {
        try {
          fallbackEnvironment = createSkyEnvironment(scene);
          fallbackEnvironment.apply({ quality, night: time === 'night' });
          scene.environmentIntensity = CITY_ENV_INTENSITY[time];
        } catch {
          fallbackEnvironment = null;
        }
      }
      if (features.trees && !forest) {
        trees = createZpTreeManager({ scene });
        await trees.loadInitial(world, source);
      }
      applyFeatures();
    },

    async stageTrees(world, source) {
      if (!trees || disposed || !features.trees) return;
      const next = createZpTreeManager({ scene });
      try {
        await next.loadInitial(world, source, true);
      } catch (error) {
        next.dispose();
        throw error;
      }
      let pending = true;
      return {
        commit() {
          if (!pending) return;
          pending = false;
          const old = trees;
          trees = next;
          try {
            trees.setQuality(quality);
          } finally {
            old?.dispose();
          }
        },
        discard() {
          if (pending) next.dispose();
          pending = false;
        },
      };
    },

    onChunkMeshes(_world, meshes, chunkId) {
      if (disposed || !enabled || !supported) return;
      if (!features.probe) return trees?.onChunk(meshes, chunkId);
      const previousFrame = cityPublishFrame;
      cityPublishFrame = scene.getFrameId();
      try {
        const undo = trees?.onChunk(meshes, chunkId);
        if (previousFrame === cityPublishFrame) return undo;
        return () => {
          cityPublishFrame = previousFrame;
          undo?.();
        };
      } catch (error) {
        cityPublishFrame = previousFrame;
        throw error;
      }
    },

    treesInBox: (minX, minZ, maxX, maxZ) =>
      (forest ?? trees?.treesInBox)?.(minX, minZ, maxX, maxZ) ?? [],

    setForest(treesInBox) {
      forest = treesInBox;
    },

    setQuality(q: Quality): void {
      quality = q;
      if (!enabled || disposed || !supported) return;
      applyFeatures();
    },

    update,

    setTime(next) {
      time = next;
      if (!fallbackEnvironment) return;
      fallbackEnvironment.apply({ quality, night: time === 'night' });
      if (!environmentTaken) scene.environmentIntensity = CITY_ENV_INTENSITY[time];
    },

    state() {
      return {
        supported,
        mode: trees?.mode() ?? 'off',
        features,
        trees: trees?.count() ?? 0,
        probeReady: probe?.isReady() ?? false,
        probeCaptures,
        postProcess: postProcess?.isEnabled() ?? false,
      };
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      sceneDisposeObserver.remove();
      trees?.dispose();
      trees = null;
      sunShadows?.dispose();
      sunShadows = null;
      lamps?.dispose();
      lamps = null;
      postProcess?.dispose();
      postProcess = null;
      restoreEnvironment();
      probe?.dispose();
      probe = null;
      resetProbeSources();
      fallbackEnvironment?.dispose();
      fallbackEnvironment = null;
      setWaterSsrMaskEnabled(scene, false);
      setZpGroundState(scene, null, 0);
      setWindowRoomAtlasMix(scene, 0);
      groundTextures = null;
    },
  };
  const sceneDisposeObserver = scene.onDisposeObservable.addOnce(() => look.dispose());
  return look;
}
