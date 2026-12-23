// Visibility layers (CB-L1). Mechanism: every city mesh gets ONE layerMask bit for its layer and a
// disabled layer clears that bit in the layerMask of every camera. Babylon then skips the mesh
// (thin instances and instances included) in the active-mesh pass without touching isVisible /
// setEnabled, which LOD, culling, hero and parked-car code keep owning. Nothing recompiles and
// no mesh is rebuilt, so a toggle costs one mask write per camera.
// Meshes arrive from many places (tile import, outdoor batcher, traffic, trees...), so they are
// collected by scene.onNewMeshAddedObservable and classified at the start of the next frame, when
// materials and parents are in place: a mesh is never drawn before it is classified.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { Scene } from '@babylonjs/core/scene';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import {
  LAYER_IDS,
  MESH_LAYER_IDS,
  classifyMesh,
  isLayerId,
  type LayerId,
  type LayerProbe,
  type MeshLayerId,
} from './layer-families';
import { setHeightfieldLayers, type HeightfieldLayers } from './heightfield-plugin';

export type LayerState = Record<LayerId, boolean>;

/** layerMask bits of the layers: above the 16 low bits that unclassified meshes keep all set. */
const FIRST_LAYER_BIT = 16;
/** Babylon's default layerMask of meshes and cameras. */
const DEFAULT_MASK = 0x0fffffff;
export const LAYERS_STORAGE_KEY = 'bell-layers';

export function layerBit(id: MeshLayerId): number {
  return 1 << (FIRST_LAYER_BIT + MESH_LAYER_IDS.indexOf(id));
}

export function allLayersOn(): LayerState {
  return Object.fromEntries(LAYER_IDS.map(id => [id, true])) as LayerState;
}

/** Camera mask that hides the given disabled layers and keeps everything else. */
export function cameraMaskFor(state: Readonly<LayerState>): number {
  let mask = DEFAULT_MASK;
  for (const id of MESH_LAYER_IDS) if (!state[id]) mask &= ~layerBit(id);
  return mask;
}

export function heightfieldLayersFor(state: Readonly<LayerState>): HeightfieldLayers {
  // Until buildings and vegetation have separate maps, even partial AO reveals hidden roofs.
  if (!state.buildings) return { shadow: 0, occlusion: 0 };
  return { shadow: 1, occlusion: state.trees ? 1 : 0.5 };
}

export interface ParsedLayersParam {
  /** explicit states from the URL: `-id` is false, `id` / `+id` is true */
  states: Partial<Record<LayerId, boolean>>;
  /** tokens that name no layer */
  unknown: string[];
}

/** Parses `?layers=-buildings,+trees` (the value of the parameter, or a whole query string). */
export function parseLayersParam(search: string): ParsedLayersParam {
  const raw = /(?:^|[?&])layers=([^&]*)/.exec(search)?.[1] ?? (search.includes('=') ? '' : search);
  let value = raw;
  try {
    value = decodeURIComponent(raw.replace(/\+/g, '%2B'));
  } catch {
    value = raw;
  }
  const states: Partial<Record<LayerId, boolean>> = {};
  const unknown: string[] = [];
  for (const token of value.split(',')) {
    const trimmed = token.trim();
    if (trimmed === '') continue;
    const off = trimmed.startsWith('-');
    const id = trimmed.replace(/^[-+]/, '');
    if (isLayerId(id)) states[id] = !off;
    else unknown.push(trimmed);
  }
  return { states, unknown };
}

/** Reads the saved state; any storage failure or malformed value leaves everything on. */
export function loadLayerState(storage: Pick<Storage, 'getItem'> | null): LayerState {
  const state = allLayersOn();
  try {
    const raw = storage?.getItem(LAYERS_STORAGE_KEY);
    if (!raw) return state;
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return state;
    for (const id of LAYER_IDS) {
      if ((parsed as Record<string, unknown>)[id] === false) state[id] = false;
    }
  } catch {
    // storage blocked or corrupt JSON: run with every layer on
  }
  return state;
}

export function saveLayerState(
  storage: Pick<Storage, 'setItem'> | null,
  state: Readonly<LayerState>,
): void {
  try {
    storage?.setItem(LAYERS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // quota or privacy mode: the state just is not remembered
  }
}

export interface LayerStats {
  meshes: number;
  triangles: number;
}

export interface LayerController {
  get(): LayerState;
  set(id: LayerId, on: boolean): void;
  /** Materials (or mesh names) that matched no rule and fell back to `buildings`. */
  unclassified(): string[];
  /** Classified meshes and triangles per layer (debug and tests). */
  stats(): Record<MeshLayerId, LayerStats>;
  /** Layer of one mesh as assigned, or null when it is not a city mesh. */
  layerOf(mesh: AbstractMesh): MeshLayerId | null;
  /** Called after every change. */
  onChange(listener: (state: Readonly<LayerState>) => void): () => void;
  dispose(): void;
}

export interface LayerOptions {
  initial?: Partial<LayerState>;
}

function ancestorsOf(mesh: AbstractMesh): string[] {
  const names: string[] = [];
  let node = mesh.parent;
  while (node && names.length < 6) {
    names.push(node.name ?? '');
    node = node.parent;
  }
  return names;
}

function materialNamesOf(mesh: AbstractMesh): string[] {
  const material = mesh.material as {
    name?: string;
    subMaterials?: ({ name?: string } | null)[];
  } | null;
  if (!material) return [];
  if (material.subMaterials) {
    return material.subMaterials.flatMap(sub => (sub?.name ? [sub.name] : []));
  }
  return material.name ? [material.name] : [];
}

function probeOf(mesh: AbstractMesh): LayerProbe {
  const metadata = mesh.metadata as
    { cityLayer?: string; volumetricTree?: boolean; treeCanopy?: boolean } | null | undefined;
  return {
    name: mesh.name ?? '',
    materials: materialNamesOf(mesh),
    ancestors: ancestorsOf(mesh),
    stampedLayer: metadata?.cityLayer,
    volumetricTree: metadata?.volumetricTree === true,
    treeCanopy: metadata?.treeCanopy === true,
  };
}

/** Starts the layer system on a scene; call once, before the first city mesh exists. */
export function attachLayers(scene: Scene, options: LayerOptions = {}): LayerController {
  const state: LayerState = { ...allLayersOn(), ...options.initial };
  const assigned = new WeakMap<AbstractMesh, MeshLayerId | null>();
  const counts = new Map<MeshLayerId, Set<AbstractMesh>>();
  const fallbacks = new Set<string>();
  const listeners = new Set<(state: Readonly<LayerState>) => void>();
  const pending = new Set<AbstractMesh>(scene.meshes);
  let shadowsDirty = true;

  const applyCameraMask = (camera: Camera): void => {
    camera.layerMask = cameraMaskFor(state);
  };
  const applyAllCameras = (): void => {
    for (const camera of scene.cameras) applyCameraMask(camera);
  };

  const classify = (mesh: AbstractMesh): void => {
    if (mesh.isDisposed()) return;
    const probe = probeOf(mesh);
    const verdict = classifyMesh(probe);
    if (!verdict) {
      assigned.set(mesh, null);
      return;
    }
    assigned.set(mesh, verdict.layer);
    mesh.layerMask = layerBit(verdict.layer);
    let members = counts.get(verdict.layer);
    if (!members) counts.set(verdict.layer, (members = new Set()));
    members.add(mesh);
    mesh.onDisposeObservable.addOnce(() => members.delete(mesh));
    if (!verdict.known) fallbacks.add(probe.materials[0] ?? probe.name);
  };

  /**
   * Shadow maps render from a caster list, which Babylon does not mask by default: a hidden
   * building would still cast its shadow. Force the check (it uses the active camera's mask).
   */
  const syncShadowMaps = (): void => {
    for (const light of scene.lights) {
      const generators = light.getShadowGenerators?.();
      if (!generators) continue;
      for (const generator of generators.values()) {
        const map = generator.getShadowMap?.();
        if (!map) continue;
        if (!map.forceLayerMaskCheck) map.forceLayerMaskCheck = true;
        if (shadowsDirty) {
          // Static (render-once) maps would keep the old casters until asked again.
          if (map.refreshRate === RenderTargetTexture.REFRESHRATE_RENDER_ONCE) {
            map.resetRefreshCounter();
          }
        }
      }
    }
    shadowsDirty = false;
  };

  const meshAdded = scene.onNewMeshAddedObservable.add(mesh => pending.add(mesh));
  const cameraAdded = scene.onNewCameraAddedObservable.add(applyCameraMask);
  const beforeRender = scene.onBeforeRenderObservable.add(() => {
    if (pending.size > 0) {
      for (const mesh of pending) classify(mesh);
      pending.clear();
    }
    // Cameras can be re-created or reset by modes; keep the mask honest (cheap integer check).
    const mask = cameraMaskFor(state);
    for (const camera of scene.cameras) if (camera.layerMask !== mask) camera.layerMask = mask;
    syncShadowMaps();
  });

  applyAllCameras();
  setHeightfieldLayers(scene, heightfieldLayersFor(state));

  return {
    get: () => ({ ...state }),
    set(id, on) {
      if (state[id] === on) return;
      state[id] = on;
      applyAllCameras();
      setHeightfieldLayers(scene, heightfieldLayersFor(state));
      shadowsDirty = true;
      for (const listener of listeners) listener({ ...state });
    },
    unclassified: () => [...fallbacks].sort(),
    stats() {
      const out = {} as Record<MeshLayerId, LayerStats>;
      for (const id of MESH_LAYER_IDS) {
        let triangles = 0;
        const members = counts.get(id);
        for (const mesh of members ?? []) triangles += mesh.getTotalIndices() / 3;
        out[id] = { meshes: members?.size ?? 0, triangles: Math.round(triangles) };
      }
      return out;
    },
    layerOf: mesh => assigned.get(mesh) ?? null,
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      scene.onNewMeshAddedObservable.remove(meshAdded);
      scene.onNewCameraAddedObservable.remove(cameraAdded);
      scene.onBeforeRenderObservable.remove(beforeRender);
      listeners.clear();
    },
  };
}
