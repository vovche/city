// The Vysoke school site manager: loads the revised bell model + bell-world semantics only when
// the player approaches, hides the low-detail hero stub while it is active, and hands a walker to
// the frame loop when the player is inside the site bounds. Far away it costs nothing.
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { PlayerInput, PlayerState } from '../game/state';
import type { CityRenderer } from '../render/city/city-renderer-api';
import { publicUrl } from '../render/public-url';
import { importWorldGlb } from '../render/world';
import { HERO_LOD, heroThing } from '../render/city/heroes/hero-names';
import { SCHOOL_HERO_ID } from '../drive/helicopter-site';
import {
  SCHOOL_SITE,
  SCHOOL_YAW,
  createSchoolWorld,
  schoolYToWorld,
  worldToSchool,
  worldYToSchool,
  type SchoolWorld,
} from './school-world';
import { createSchoolSkirt } from './school-skirt';
import { yardHeight } from './school-yard';
import { createSchoolWalker, type SchoolWalker } from './school-walker';
import { createSchoolTrees, type SchoolTrees } from './school-trees';
import { createSchoolShadow, type SchoolShadow } from './school-shadow';
import {
  SCHOOL_SUN,
  createSchoolMaterials,
  type SchoolMaterials,
  type SchoolTime,
} from './school-materials';
import { createSchoolDoors, type SchoolDoor, type SchoolDoors } from './school-doors';
import type { Quality } from '../render/quality-levels';

const ASSET_ROOT = '/assets/school-vysoke';
const PRELOAD_M = 280;
const UNLOAD_M = 480;
const RETRY_MS = 15_000;
const UPDATE_MS = 150;
/** bell-classic's lawn and trunk paint. */
const WHITEWASH = '#e5e1d4';
/** The material of the lawn in school.glb. */
const LAWN_MATERIAL = 'm58';

export interface SchoolSite {
  readonly world: SchoolWorld | null;
  readonly walker: SchoolWalker | null;
  readonly loaded: boolean;
  contains(x: number, z: number): boolean;
  enter(state: PlayerState): void;
  step(input: PlayerInput, dt: number): PlayerState;
  update(eyeX: number, eyeZ: number): void;
  dispose(): void;
}

export interface SchoolSiteOptions {
  scene: Scene;
  getRenderer(): Pick<CityRenderer, 'setHidden'> | null;
  isActive(): boolean;
  quality(): Quality;
  time: SchoolTime;
  /** Puts the yard's slope into the ground the city drives and walks on; null takes it out. */
  setGround(ground: ((x: number, z: number) => number | null) | null): void;
}

const yardGround = (x: number, z: number): number | null => {
  const local = worldToSchool(x, z);
  const height = yardHeight(local.x, local.z);
  return height === null ? null : schoolYToWorld(height);
};

interface LoadedModel {
  outer: TransformNode;
  inner: TransformNode;
  meshes: AbstractMesh[];
  roots: TransformNode[];
  trees: SchoolTrees;
  materials: SchoolMaterials;
  shadow: SchoolShadow;
  doors: SchoolDoors;
}

const classicLod = (scene: Scene): AbstractMesh[] =>
  scene.meshes.filter(mesh => {
    let node: { name?: string | null; parent?: unknown } | null | undefined = mesh;
    while (node) {
      if ((node.name ?? '').includes(`${HERO_LOD}${SCHOOL_HERO_ID}`)) return true;
      node = node.parent as { name?: string | null; parent?: unknown } | null | undefined;
    }
    return false;
  });

export function createSchoolSite(options: SchoolSiteOptions): SchoolSite {
  const { scene } = options;
  let world: SchoolWorld | null = null;
  let walker: SchoolWalker | null = null;
  let model: LoadedModel | null = null;
  let loading = false;
  let failedAt = 0;
  let disposed = false;
  let hidden = false;
  let nextCheck = 0;
  let lastFrame = 0;
  let cameraObserver: (() => void) | null = null;

  // Called on every update: the renderer can arrive after the school, and the landmark layer
  // shows its own school again whenever its distance changes.
  const setTownHidden = (next: boolean): void => {
    if (!next && !hidden) return;
    hidden = next;
    const renderer = options.getRenderer();
    if (!renderer) {
      // Tiles stream in after the school too: hide what has arrived since the last time.
      for (const mesh of classicLod(scene)) mesh.setEnabled(!next);
      return;
    }
    renderer.setHidden([`${HERO_LOD}${SCHOOL_HERO_ID}`], next);
    // The full landmark stays away until its layer asks for it again.
    renderer.setHidden([heroThing(SCHOOL_HERO_ID)], true);
  };

  const disposeModel = (): void => {
    if (!model) return;
    const { meshes, roots, outer, inner, trees, materials, shadow } = model;
    cameraObserver?.();
    trees.dispose();
    shadow.dispose();
    for (const mesh of meshes) mesh.dispose(false, false);
    for (const root of roots) root.dispose(false, false);
    materials.dispose();
    inner.dispose(false, false);
    outer.dispose(false, false);
    model = null;
    options.setGround(null);
    setTownHidden(false);
  };

  const load = (): void => {
    if (loading || world || failedAt > 0 || disposed) return;
    loading = true;
    void (async () => {
      const response = await fetch(publicUrl(`${ASSET_ROOT}/world.json`));
      if (!response.ok) throw new Error(`world.json: HTTP ${response.status}`);
      const parsed = createSchoolWorld(await response.json());
      const imported = await importWorldGlb(scene, publicUrl(`${ASSET_ROOT}/school.glb`), null, {
        decodeTile: null,
      });
      if (disposed) {
        imported.meshes.forEach((mesh: AbstractMesh) => mesh.dispose(false, true));
        return;
      }
      const outer = new TransformNode('school-site/root', scene);
      outer.position.set(SCHOOL_SITE.x, SCHOOL_SITE.baseY, SCHOOL_SITE.z);
      outer.rotation.y = -SCHOOL_YAW;
      outer.scaling.setAll(SCHOOL_SITE.scale);
      const inner = new TransformNode('school-site/inner', scene);
      inner.parent = outer;
      inner.position.set(-SCHOOL_SITE.anchorX, -SCHOOL_SITE.groundY, -SCHOOL_SITE.anchorZ);
      for (const root of imported.roots) root.parent = inner;
      outer.computeWorldMatrix(true);
      inner.computeWorldMatrix(true);
      const toSchool = Matrix.Invert(inner.getWorldMatrix());
      const quality = options.quality();
      const shadow = createSchoolShadow(
        scene,
        toSchool,
        SCHOOL_SUN,
        quality === 'low' ? 2048 : 4096,
      );
      const materials = createSchoolMaterials(scene, shadow, options.time);
      const meshes = imported.meshes.filter(mesh => mesh.getTotalVertices() > 0);
      const lawn = meshes.find(mesh => mesh.material?.name === LAWN_MATERIAL);
      materials.apply(meshes);
      if (lawn?.material) {
        const skirt = createSchoolSkirt(scene, lawn.material);
        skirt.parent = inner;
        meshes.push(skirt);
        imported.meshes.push(skirt);
      }
      // Reveal the school whole: a mesh whose shader is still compiling is simply not drawn.
      await Promise.all(
        meshes.map(mesh => mesh.material!.forceCompilationAsync(mesh).catch(() => undefined)),
      );
      if (disposed) return;
      const trees = createSchoolTrees(scene, quality, materials.flat('whitewash', WHITEWASH));
      // Glass lets the sun in.
      shadow.draw(meshes.filter(mesh => !mesh.material?.needAlphaBlending()));
      const doors = createSchoolDoors(
        (parsed.data.doors ?? []) as SchoolDoor[],
        scene.transformNodes.filter(node => node.name.startsWith('door/')),
      );
      const observer = scene.onBeforeRenderObservable.add(() => {
        const eye = scene.activeCamera?.globalPosition;
        if (!eye) return;
        const local = Vector3.TransformCoordinates(eye, toSchool);
        materials.setCamera(local);
        const now = performance.now();
        const dt = Math.min(0.1, (now - lastFrame) / 1000);
        lastFrame = now;
        const state = options.isActive() ? walker?.get() : undefined;
        const at = state && parsed.worldToLocal(state.x, state.z);
        doors.update(at ? { ...at, y: worldYToSchool(state!.y) } : null, dt);
        trees.setCamera(eye.x, eye.z);
      });
      cameraObserver = () => {
        scene.onBeforeRenderObservable.remove(observer);
        cameraObserver = null;
      };
      world = parsed;
      walker = createSchoolWalker(parsed);
      model = {
        outer,
        inner,
        meshes: imported.meshes,
        roots: imported.roots,
        trees,
        materials,
        shadow,
        doors,
      };
      options.setGround(yardGround);
      setTownHidden(true);
    })()
      .catch(error => {
        failedAt = performance.now();
        console.warn(`Школа у Високому: ${String(error)}`);
      })
      .finally(() => {
        loading = false;
      });
  };

  return {
    get world() {
      return world;
    },
    get walker() {
      return walker;
    },
    get loaded() {
      return model !== null && world !== null;
    },
    contains(x, z) {
      return world ? world.containsWorld(x, z) : false;
    },
    enter(state) {
      if (!walker || !world) return;
      const y = world.floorAtWorld(state.x, state.z, state.y) ?? state.y;
      walker.place(state.x, y, state.z, state.yaw);
    },
    step(input, dt) {
      if (!walker) throw new Error('School site is not loaded');
      return walker.step(input, dt);
    },
    update(eyeX, eyeZ) {
      if (disposed) return;
      const now = performance.now();
      if (now < nextCheck) return;
      nextCheck = now + UPDATE_MS;
      if (model) setTownHidden(true);
      const distance = Math.hypot(eyeX - SCHOOL_SITE.x, eyeZ - SCHOOL_SITE.z);
      if (!world && !loading && distance < PRELOAD_M) {
        if (failedAt === 0 || now - failedAt > RETRY_MS) {
          failedAt = 0;
          load();
        }
      }
      if (model && !options.isActive() && distance > UNLOAD_M) {
        disposeModel();
        world = null;
        walker = null;
      }
    },
    dispose() {
      disposed = true;
      disposeModel();
      world = null;
      walker = null;
    },
  };
}
