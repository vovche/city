// Shader compile error guard: records each material's first meaningful compile error, logs it once,
// and on the first failure disables the Bell MaterialPlugins on that material so it retries as a
// plain StandardMaterial/PBRMaterial. One fallback per material; a plain failure stops the retry.
import { forgetPerMeshPlugin } from './fast-draws';
import { CITY_SURFACE_PLUGIN } from './okh-art/names';
import { Material } from '@babylonjs/core/Materials/material';
import type { Effect } from '@babylonjs/core/Materials/effect';
import type { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { MaterialPluginManager } from '@babylonjs/core/Materials/materialPluginManager';
import type { Observer } from '@babylonjs/core/Misc/observable';
import type { Scene } from '@babylonjs/core/scene';

export interface ShaderErrorEntry {
  /** material name (dedup key) */
  material: string;
  /** first meaningful line of the driver error */
  reason: string;
  /** how many error callbacks this material reported */
  count: number;
  /** our plugins were disabled and the material was recompiled plain */
  fallback?: boolean;
  /** the plain material failed too: it is not drawn */
  failed?: boolean;
}

export const MAX_ERROR_REASON_CHARS = 120;
/** Names registered through RegisterMaterialPlugin by the render plugins (render/*-plugin.ts). */
const BELL_PLUGIN_NAMES = [
  'BellFacade',
  'BellWindow',
  'BellRoof',
  'BellGround',
  CITY_SURFACE_PLUGIN,
  'BellHeightfield',
  'BellZpGround',
  'BellWater',
  'BellCitySky',
  'BellTreeFog',
  'BellVolumetricFoliage',
  'BellCarPaint',
  'BellPageLight',
] as const;

const ERROR_WORD_PREFIX = /^(?:(?:Error|ERROR|WARNING)\s*:\s*)+/i;
const SHADER_STAGE_PREFIX = /^(?:VERTEX|FRAGMENT)\s+SHADER\s+ERROR\s*:\s*/i;
const DRIVER_LINE_PREFIX = /^\d+\s*:\s*\d+\s*:\s*/;
const STACK_LINE = /^\s*at\s+/;

function cleanErrorLine(raw: string): string {
  return raw
    .trim()
    .replace(ERROR_WORD_PREFIX, '')
    .replace(SHADER_STAGE_PREFIX, '')
    .replace(DRIVER_LINE_PREFIX, '')
    .trim();
}

/** First meaningful line of a WebGL compile error, without "ERROR: 0:" noise, at most 120 chars. */
export function firstShaderErrorLine(errors: unknown): string {
  const text =
    typeof errors === 'string'
      ? errors
      : errors instanceof Error
        ? errors.message
        : String(errors ?? '');
  for (const raw of text.split(/\r?\n/)) {
    if (STACK_LINE.test(raw)) continue;
    const line = cleanErrorLine(raw);
    if (!line) continue;
    if (line.length <= MAX_ERROR_REASON_CHARS) return line;
    return `${line.slice(0, MAX_ERROR_REASON_CHARS - 1).trimEnd()}…`;
  }
  return 'помилка шейдера';
}

type PluginInternals = MaterialPluginBase & {
  _pluginDefineNames?: Record<string, unknown>;
};

type ManagerInternals = MaterialPluginManager & {
  _plugins?: MaterialPluginBase[];
  _activePlugins?: MaterialPluginBase[];
  _activePluginsForExtraEvents?: MaterialPluginBase[];
};

type MaterialInternals = Material & { _createUniformBuffer?: () => void };

function removeFrom(list: MaterialPluginBase[] | undefined, plugin: MaterialPluginBase): void {
  if (!list) return;
  const index = list.indexOf(plugin);
  if (index >= 0) list.splice(index, 1);
}

/**
 * Turns off every Bell plugin attached to a material. Babylon 9 has no public deactivate; the
 * supported off switch is each plugin's own define set to false plus taking it out of the
 * manager's active lists so no defines, uniforms or GLSL are injected on the next compile.
 */
export function disableBellPlugins(material: Material): boolean {
  const manager = material.pluginManager as ManagerInternals | null | undefined;
  if (!manager) return false;
  let disabled = false;
  for (const name of BELL_PLUGIN_NAMES) {
    const plugin = manager.getPlugin?.(name) as PluginInternals | null | undefined;
    if (!plugin) continue;
    if (plugin._pluginDefineNames) {
      for (const key of Object.keys(plugin._pluginDefineNames)) {
        plugin._pluginDefineNames[key] = false;
      }
    }
    forgetPerMeshPlugin(material, plugin);
    removeFrom(manager._plugins, plugin);
    removeFrom(manager._activePlugins, plugin);
    removeFrom(manager._activePluginsForExtraEvents, plugin);
    disabled = true;
  }
  if (!disabled) return false;
  if ((manager._plugins?.length ?? 0) === 0) material.pluginManager = undefined;
  // Rebuild the UBO layout without the removed plugins' uniforms on the next compile.
  (material as MaterialInternals)._createUniformBuffer?.();
  return true;
}

export interface ShaderGuard {
  getErrors(): readonly ShaderErrorEntry[];
  dispose(): void;
}

interface MaterialState {
  fallbackTried: boolean;
  fallbackReason: string | null;
}

interface GuardState {
  entries: ShaderErrorEntry[];
  byName: Map<string, ShaderErrorEntry>;
  materials: WeakMap<Material, MaterialState>;
  hooked: WeakSet<Material>;
  effects: WeakSet<Effect>;
  observer: Observer<Material> | null;
  renderObserver: Observer<Scene> | null;
  removeObserver: Observer<Material> | null;
  disposed: boolean;
}

const activeGuards = new WeakMap<Scene, ShaderGuard>();
let latestState: GuardState | null = null;

/** Errors of the latest installed guard, for the diagnostics panel and `__bell.shaderErrors`. */
export function getShaderErrors(): readonly ShaderErrorEntry[] {
  return latestState && !latestState.disposed ? latestState.entries : [];
}

function recordError(state: GuardState, material: Material, errors: unknown): void {
  const name = material.name || `material#${material.uniqueId}`;
  const reason = firstShaderErrorLine(errors);
  let materialState = state.materials.get(material);
  if (!materialState) {
    materialState = { fallbackTried: false, fallbackReason: null };
    state.materials.set(material, materialState);
  }
  let entry = state.byName.get(name);
  if (!entry) {
    entry = { material: name, reason, count: 0 };
    state.byName.set(name, entry);
    state.entries.push(entry);
    console.error(`shader ${name}: ${reason}`);
  }
  entry.count += 1;

  if (materialState.fallbackTried) {
    // Same error as the plugin build: a queued submesh still reporting the old permutation.
    if (materialState.fallbackReason === reason) return;
    entry.failed = true;
    entry.reason = reason;
    return;
  }
  materialState.fallbackTried = true;
  materialState.fallbackReason = reason;
  if (!disableBellPlugins(material)) {
    // Another material with the same name already fell back: only mark not-drawn when no
    // fallback variant exists for this entry.
    if (!entry.fallback) {
      entry.failed = true;
      entry.reason = reason;
    }
    return;
  }
  entry.fallback = true;
  // A duplicate-named material without Bell plugins may have reported first; this fallback
  // is the drawing variant for that name.
  delete entry.failed;
  material.markAsDirty(Material.AllDirtyFlag);
  // Let the failed compile finish unwinding, then throw away its cached failed effects so the
  // next frame builds the plain material from scratch (works for frozen materials too).
  queueMicrotask(() => {
    if (state.disposed || !material.getScene() || material.getScene().isDisposed) return;
    material.resetDrawCache();
    material.markAsDirty(Material.AllDirtyFlag);
  });
}

function handleEffectError(
  state: GuardState,
  scene: Scene,
  material: Material,
  effect: Effect | null | undefined,
  errors: unknown,
): void {
  const firstScan = effect && !state.effects.has(effect) ? effect : null;
  if (firstScan) {
    state.effects.add(firstScan);
    // The engine caches effects by shader+defines, not by the material's plugin code: evict the
    // failed entry so other materials compile fresh and report their own failure.
    const engine = scene.getEngine() as unknown as { _compiledEffects?: Record<string, Effect> };
    const key = (firstScan as unknown as { _key?: string })._key;
    if (key && engine._compiledEffects?.[key] === firstScan) delete engine._compiledEffects[key];
  }
  recordError(state, material, errors);
  if (!firstScan) return;
  // Several materials can share one cached failed effect; only the creator got onError.
  for (const mesh of scene.meshes) {
    for (const subMesh of mesh.subMeshes ?? []) {
      if (subMesh.effect !== firstScan) continue;
      const other = subMesh.getMaterial();
      if (other && other !== material) recordError(state, other, errors);
    }
  }
}

/** Hooks every existing and future material of the scene; returns the guard for the panel. */
export function installShaderGuard(scene: Scene): ShaderGuard {
  const existing = activeGuards.get(scene);
  if (existing) return existing;
  const state: GuardState = {
    entries: [],
    byName: new Map(),
    materials: new WeakMap(),
    hooked: new WeakSet(),
    effects: new WeakSet(),
    observer: null,
    renderObserver: null,
    removeObserver: null,
    disposed: false,
  };
  const hook = (material: Material, newly?: Material[]): void => {
    if (state.disposed || state.hooked.has(material)) return;
    state.hooked.add(material);
    newly?.push(material);
    const previous = material.onError;
    material.onError = (effect: Effect, errors: string) => {
      previous?.(effect, errors);
      if (!state.disposed) handleEffectError(state, scene, material, effect, errors);
    };
  };
  /** A material compiled before its hook landed: read the failed effects left on its submeshes. */
  const recoverFailed = (materials: readonly Material[]): void => {
    if (materials.length === 0) return;
    const targets = new Set(materials);
    for (const mesh of scene.meshes) {
      const material = mesh.material;
      if (!material || !targets.has(material)) continue;
      for (const subMesh of mesh.subMeshes ?? []) {
        const error = subMesh.effect?.getCompilationError?.();
        if (error) handleEffectError(state, scene, material as Material, subMesh.effect, error);
      }
    }
  };
  const newly: Material[] = [];
  for (const material of scene.materials) hook(material, newly);
  recoverFailed(newly);
  state.observer = scene.onNewMaterialAddedObservable.add(material => {
    // Deferred by one timer turn in Babylon; recover failures that happened before it fired.
    const added: Material[] = [];
    hook(material, added);
    recoverFailed(added);
  });
  // Sweep before each render so a material created synchronously before compile is still hooked.
  // New materials join at the end of the list, but a removal puts the last one into the hole.
  let swept = scene.materials.length;
  state.removeObserver = scene.onMaterialRemovedObservable.add(() => {
    swept = 0;
  });
  state.renderObserver = scene.onBeforeRenderObservable.add(() => {
    const { materials } = scene;
    if (swept === materials.length) return;
    const added: Material[] = [];
    for (let i = swept < materials.length ? swept : 0; i < materials.length; i++)
      hook(materials[i]!, added);
    swept = materials.length;
    recoverFailed(added);
  });
  const guard: ShaderGuard = {
    getErrors: () => state.entries,
    dispose: () => {
      if (state.disposed) return;
      state.disposed = true;
      state.observer?.remove();
      state.observer = null;
      state.renderObserver?.remove();
      state.renderObserver = null;
      state.removeObserver?.remove();
      state.removeObserver = null;
      activeGuards.delete(scene);
      if (latestState === state) latestState = null;
    },
  };
  latestState = state;
  activeGuards.set(scene, guard);
  return guard;
}
