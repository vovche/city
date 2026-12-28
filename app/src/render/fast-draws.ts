// Draws runs of static meshes that share a material without repeating Babylon's whole per-mesh path.
//
// The city is hundreds of meshes with a few dozen materials, sorted by material. For the first mesh
// of a run Babylon sets the program, state, textures and uniforms; for the next one it repeats all
// of that to arrive at the same values. Here the followers only bind what differs: their geometry,
// their world matrix when it differs, and the per-mesh uniforms of plugins that declare them.
// The GL state of every draw is the same as before, so the picture is too.
//
// A mesh follows only when nothing can tell the difference; everything else (moving, instanced,
// see-through, observed, not yet frozen) takes the normal path. This reads Babylon internals:
// `tests/unit/fast-draws.test.ts` fails when an upgrade renames one.
import type { Effect } from '@babylonjs/core/Materials/effect';
import type { Material } from '@babylonjs/core/Materials/material';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Matrix } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { RenderingGroup } from '@babylonjs/core/Rendering/renderingGroup';
import type { Light } from '@babylonjs/core/Lights/light';
import type { Scene } from '@babylonjs/core/scene';

/** A material plugin whose uniforms depend on the drawn mesh, not only on material and scene. */
export interface PerMeshPlugin {
  /** False when the compiled shader of this submesh does not read them. */
  readsMesh(subMesh: SubMesh): boolean;
  bindMesh(ubo: UniformBuffer, scene: Scene, subMesh: SubMesh): void;
}

const perMeshPlugins = new WeakMap<Material, PerMeshPlugin>();

/** Its material's followers still get `bindMesh` before every draw. */
export function registerPerMeshPlugin(material: Material, plugin: PerMeshPlugin): void {
  perMeshPlugins.set(material, plugin);
}

/** After a shader failure the plugins are taken off the material, its uniforms with them. */
export function forgetPerMeshPlugin(material: Material, removed?: object): void {
  // A retry can remove a wall plugin from a crowd material without removing its pose binding.
  if (!removed || perMeshPlugins.get(material) === removed) perMeshPlugins.delete(material);
}

/** Whether the shader of this submesh was compiled with `define`. */
export const compiledWith = (subMesh: SubMesh, define: string): boolean =>
  !!(subMesh.materialDefines as Record<string, unknown> | null)?.[define];

/** The Babylon internals used here. */
interface MeshInternals {
  _internalAbstractMeshDataInfo: {
    _isActive: boolean;
    _isActiveIntermediate: boolean;
    _onlyForInstances: boolean;
    _onlyForInstancesIntermediate: boolean;
  };
  _internalMeshDataInfo: {
    _onBeforeRenderObservable?: unknown;
    _onBeforeBindObservable?: unknown;
    _onBeforeDrawObservable?: unknown;
    _onAfterRenderObservable?: unknown;
    _effectiveMaterial: Material | null;
    _effectiveSideOrientation: number;
  };
  _instanceDataStorage: { overridenInstanceCount: number; hardwareInstancedRendering: boolean };
  _userInstancedBuffersStorage?: unknown;
  _occlusionDataStorage?: unknown;
  _unIndexed: boolean;
  _geometry: {
    _vertexArrayObjects?: Record<string, WebGLVertexArrayObject>;
    _indexBuffer: { is32Bits: boolean } | null;
  } | null;
  _getWorldMatrixDeterminant(): number;
}
interface MaterialInternals {
  _uniformBuffer: UniformBuffer;
  _getEffectiveOrientation(mesh: Mesh): number;
}
interface SubMeshInternals {
  _drawWrapper: {
    effect: Effect | null;
    _wasPreviouslyReady: boolean;
    _wasPreviouslyUsingInstances: boolean | null;
    _forceRebindOnNextCall: boolean;
    defines: { isDirty?: boolean } | string | null;
  } | null;
}
interface SceneInternals {
  _activeIndices: { addCount(count: number, fetchResult: boolean): void };
  _beforeRenderingMeshStage: { length: number };
  _afterRenderingMeshStage: { length: number };
  _isInIntermediateRendering(): boolean;
  _activeMeshesFrozenButKeepClipping: boolean;
}
interface EngineInternals {
  _drawCalls: { current: number };
  bindVertexArrayObject(vao: WebGLVertexArrayObject, indexBuffer: unknown): void;
}
type RenderSorted = (
  subMeshes: { data: SubMesh[]; length: number },
  compare: ((a: SubMesh, b: SubMesh) => number) | null,
  camera: unknown,
  transparent: boolean,
  disableDepthPrePass?: boolean,
) => void;

/** Clockwise ↔ counter-clockwise: a mirrored world matrix flips the front side. */
const FLIP_ORIENTATION = 1;
const DEPTH_FUNCTION_DEFAULT = 0;
const TRIANGLES = 0;

/** What the last normal draw left bound, and what a follower must match. */
interface Leader {
  material: Material;
  effect: Effect;
  world: Matrix;
  visibility: number;
  orientation: number;
  /** Lights are bound again for every mesh until its material is frozen. */
  lights: readonly Light[];
}

/** State that Babylon restores after each draw, or passes drawn twice, cannot be carried over. */
function materialCanLead(material: Material): boolean {
  return (
    !material.checkReadyOnEveryCall &&
    material.fillMode === TRIANGLES &&
    !material.disableDepthWrite &&
    !material.disableColorWrite &&
    !material.forceDepthWrite &&
    !material.separateCullingPass &&
    material.depthFunction === DEPTH_FUNCTION_DEFAULT
  );
}

/** Nothing but the mesh itself is drawn and nobody watches it being drawn. */
function meshIsPlain(mesh: Mesh, scene: SceneInternals): boolean {
  const m = mesh as unknown as MeshInternals;
  const data = m._internalMeshDataInfo;
  const active = m._internalAbstractMeshDataInfo;
  return (
    !mesh.hasInstances &&
    !mesh.hasThinInstances &&
    !m._userInstancedBuffersStorage &&
    !mesh.skeleton &&
    !mesh.morphTargetManager &&
    !mesh.bakedVertexAnimationManager &&
    !mesh.ignoreCameraMaxZ &&
    !m._occlusionDataStorage &&
    !m._unIndexed &&
    !mesh.forcedInstanceCount &&
    !m._instanceDataStorage.overridenInstanceCount &&
    !data._onBeforeRenderObservable &&
    !data._onBeforeBindObservable &&
    !data._onBeforeDrawObservable &&
    !data._onAfterRenderObservable &&
    !(scene._isInIntermediateRendering()
      ? active._onlyForInstancesIntermediate
      : active._onlyForInstances) &&
    mesh.isVisible &&
    mesh.isEnabled()
  );
}

function orientationOf(mesh: Mesh, material: Material): number {
  const orientation = (material as unknown as MaterialInternals)._getEffectiveOrientation(mesh);
  const mirrored = (mesh as unknown as MeshInternals)._getWorldMatrixDeterminant() < 0;
  return mirrored ? FLIP_ORIENTATION - orientation : orientation;
}

/** Frozen tile meshes each own an identity matrix: the same transform in different objects. */
const sameTransform = (a: Matrix, b: Matrix): boolean =>
  a === b || (a.isIdentity() && b.isIdentity());

/** Switch for comparing pictures, and totals since the page was opened. */
const sameLights = (a: readonly Light[], b: readonly Light[]): boolean =>
  a.length === b.length && a.every((light, i) => light === b[i]);

/** The next normal draw of this submesh would pick another shader. */
const isDirty = (defines: { isDirty?: boolean } | string | null): boolean =>
  typeof defines === 'object' && !!defines?.isDirty;

export const fastDraws = { enabled: true, normal: 0, followers: 0 };

/** Draws `subMesh` right after its leader; false = it needs the normal path. */
function follow(leader: Leader, subMesh: SubMesh, scene: Scene): boolean {
  const mesh = subMesh.getRenderingMesh();
  const material = subMesh.getMaterial();
  if (material !== leader.material || mesh !== subMesh.getMesh()) return false;
  const wrapper = (subMesh as unknown as SubMeshInternals)._drawWrapper;
  if (
    !wrapper ||
    wrapper.effect !== leader.effect ||
    !wrapper._wasPreviouslyReady ||
    wrapper._wasPreviouslyUsingInstances ||
    wrapper._forceRebindOnNextCall
  )
    return false;
  if (
    !material.isFrozen &&
    (isDirty(wrapper.defines) || !sameLights(mesh.lightSources, leader.lights))
  )
    return false;
  const s = scene as unknown as SceneInternals;
  if (mesh.visibility !== leader.visibility || !meshIsPlain(mesh, s)) return false;
  const m = mesh as unknown as MeshInternals;
  const vao = m._geometry?._vertexArrayObjects?.[leader.effect.key];
  if (!vao || !m._geometry!._indexBuffer) return false;
  if (orientationOf(mesh, material) !== leader.orientation) return false;
  const world = mesh.getWorldMatrix();
  const moved = !sameTransform(world, leader.world);
  // A ShaderMaterial takes `worldViewProjection` and the like from its own bind, not from the mesh.
  if (moved && material.getClassName() === 'ShaderMaterial') return false;

  const active = m._internalAbstractMeshDataInfo;
  if (active._isActiveIntermediate) active._isActiveIntermediate = false;
  else active._isActive = false;

  const engine = scene.getEngine();
  (engine as unknown as EngineInternals).bindVertexArrayObject(vao, m._geometry!._indexBuffer);
  if (moved) {
    mesh.getMeshUniformBuffer().bindToEffect(leader.effect, 'Mesh');
    mesh.transferToEffect(world);
    leader.world = world;
  }
  const plugin = perMeshPlugins.get(material);
  if (plugin?.readsMesh(subMesh)) {
    const ubo = (material as unknown as MaterialInternals)._uniformBuffer;
    plugin.bindMesh(ubo, scene, subMesh);
    ubo.update();
  }
  engine.drawElementsType(TRIANGLES, subMesh.indexStart, subMesh.indexCount);
  s._activeIndices.addCount(subMesh.indexCount, false);
  return true;
}

/** Remembers what the normal draw of `subMesh` left bound; null when it cannot lead a run. */
function lead(subMesh: SubMesh, scene: Scene): Leader | null {
  const mesh = subMesh.getRenderingMesh();
  const material = subMesh.getMaterial();
  if (!material || mesh !== subMesh.getMesh() || !materialCanLead(material)) return null;
  if (!meshIsPlain(mesh, scene as unknown as SceneInternals)) return null;
  const effect = (subMesh as unknown as SubMeshInternals)._drawWrapper?.effect;
  if (!effect || scene.getCachedMaterial() !== material || scene.getCachedEffect() !== effect)
    return null;
  return {
    material,
    effect,
    world: mesh.getWorldMatrix(),
    visibility: mesh.visibility,
    orientation: orientationOf(mesh, material),
    lights: mesh.lightSources,
  };
}

const effectId = (subMesh: SubMesh): number =>
  (subMesh as unknown as SubMeshInternals)._drawWrapper?.effect?.uniqueId ?? 0;

/** One material can have several shader variants: puts each variant into one run. */
function groupByEffect(sorted: SubMesh[]): void {
  for (let from = 0; from < sorted.length;) {
    const material = sorted[from]!.getMaterial();
    let to = from + 1;
    let mixed = false;
    while (to < sorted.length && sorted[to]!.getMaterial() === material) {
      mixed ||= effectId(sorted[to]!) !== effectId(sorted[from]!);
      to++;
    }
    if (mixed) {
      const run = sorted.slice(from, to).sort((a, b) => effectId(a) - effectId(b));
      for (let i = 0; i < run.length; i++) sorted[from + i] = run[i]!;
    }
    from = to;
  }
}

let installed = false;

/** Replaces the opaque and alpha-test loops of every rendering group; see the file header. */
export function installFastDraws(): void {
  if (installed) return;
  installed = true;
  const groups = RenderingGroup as unknown as { _RenderSorted: RenderSorted };
  const original = groups._RenderSorted;
  groups._RenderSorted = (subMeshes, compare, camera, transparent, disableDepthPrePass) => {
    const scene = subMeshes.data[0]!.getMesh().getScene();
    const s = scene as unknown as SceneInternals;
    // Outlines and pre-passes add work around every mesh; see-through meshes sort by distance.
    if (
      transparent ||
      !fastDraws.enabled ||
      s._beforeRenderingMeshStage.length ||
      s._afterRenderingMeshStage.length ||
      s._activeMeshesFrozenButKeepClipping ||
      scene.forceWireframe ||
      scene.forcePointsCloud ||
      scene.getEngine().isWebGPU
    ) {
      original(subMeshes, compare, camera, transparent, disableDepthPrePass);
      return;
    }
    const sorted = subMeshes.data.slice(0, subMeshes.length);
    if (compare) sorted.sort(compare);
    groupByEffect(sorted);
    const { _drawCalls: draws } = scene.getEngine() as unknown as EngineInternals;
    let leader: Leader | null = null;
    for (const subMesh of sorted) {
      if (leader && follow(leader, subMesh, scene)) {
        fastDraws.followers++;
        continue;
      }
      const before = draws.current;
      subMesh.render(false);
      fastDraws.normal++;
      // Babylon silently skips a mesh that is not ready: then nothing of it is bound.
      leader = draws.current === before + 1 ? lead(subMesh, scene) : null;
    }
  };
}
