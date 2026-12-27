// Draws every licensed car of a scene. Traffic, parked cars and whoever else has cars only keep
// lists (car-batch.ts); once a frame the renderer sorts the visible ones by distance into one mesh
// per model and level of detail, so all systems together share the draw calls.
import type { CarCabin } from './car-cabin';
import type { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Observer } from '@babylonjs/core/Misc/observable';
import type { Scene } from '@babylonjs/core/scene';
import type { CarModelSpec } from './car-catalog';
import { hasPageLight } from '../render/light/page-light-state';
import { createCarGround, type CarGround } from './car-ground-marks';
import { CAR_FLOATS, CarInstances, DENT_OFFSET, LOOK_OFFSET } from './car-instances';
import type { CarLibrary } from './car-library';
import { CAR_DIMENSIONS, carVertexData, type CarKind } from './car-model';
import { disposePlainCarMaterial, plainCarMaterial } from './car-paint-plugin';

/** A level ends where the car gets this tall on a picture 900 px high, m for a 1.45 m car. */
const LEVEL_ENDS_M = [26, 64, 170] as const;
const REFERENCE_HEIGHT_PX = 900;
const REFERENCE_FOV_RAD = 0.8;
const REFERENCE_CAR_HEIGHT_M = 1.45;
/** Coarser pictures may use coarser cars, but not below this share of the distances. */
const LEAST_DETAIL = 0.6;
const MOST_DETAIL = 1.5;

/** Cars of one system and one model: a flat list of CAR_FLOATS numbers per car. */
export interface CarList {
  readonly spec: CarModelSpec;
  readonly model: CarModelMeshes;
  data: Float32Array;
  count: number;
  /** Camera of a scene that has none yet. */
  eye: { x: number; y: number; z: number };
}

/** The meshes of one model of one library, shared by all lists of it. */
export interface CarModelMeshes {
  readonly id: string;
  readonly library: CarLibrary;
  readonly levels: CarInstances[];
  lists: number;
}

/** A car that is its own mesh (the player's): the shadow under it and its look from far away. */
export interface CarBody {
  readonly mesh: Mesh;
  readonly size: Pick<CarModelSpec, 'kind' | 'length' | 'width' | 'height'>;
  /** The values of LOOK_ATTRIBUTE, DENT_ATTRIBUTE and LEAN_ATTRIBUTE. */
  readonly look: Float32Array;
  readonly dent: Float32Array;
  readonly lean: Float32Array;
  /** Optional inspection level for the car studio. */
  detailLevel?: number;
  /** Somebody drives it: its lamps are on after dusk. */
  lights: boolean;
  /** Who sits beside the driver: an id from `RIDER_ID` on. */
  rider?: number;
  /** Adjustment of the seat rails, metres. */
  seatTravel?: number;
  /** Four bits in WHEEL_CODE order for the visual tyre contacts. */
  flatTyres?: number;
  /** Inputs for the active cockpit only. Speed is signed, in m/s. */
  cockpit?: { speed: number; throttle: number };
  /** Model of the library, or `hero/<kind>` for the game's own car. */
  readonly model: string;
}

export type CarDrivers = (
  eye: Vector3,
  visit: (
    id: number,
    world: Matrix,
    seat: CarCabin,
    steer: number,
    police: boolean | 'field',
    body?: CarBody,
  ) => void,
) => void;

/** Who draws the cars of a scene. Everybody else only keeps lists and bodies. */
export interface CarRenderer {
  /** Null when the library has no such model. `name` tells the owner of the list. */
  open(library: CarLibrary, id: string, name: string, capacity: number): CarList | null;
  close(list: CarList): void;
  addBody(body: CarBody): void;
  removeBody(body: CarBody): void;
  forEachDriver?: CarDrivers;
  bodyOf?(mesh: Mesh): CarBody | undefined;
  setPassengerCar?(pose: { x: number; y: number; z: number; speed?: number } | null): void;
  /** It has the geometry itself: the mesh of a body is only its place in the world. */
  readonly hollowBodies?: boolean;
}
/** A mesh of its own has no levels: here it hands over to the silhouette, m. */
const BODY_END_M = 90;

/** Draws with Babylon: one instanced mesh per model and level of detail. */
class MeshCarRenderer implements CarRenderer {
  private readonly models: CarModelMeshes[] = [];
  private readonly lists = new Set<CarList>();
  private readonly bodies = new Set<CarBody>();
  private readonly far = new Map<CarKind, CarInstances>();
  private readonly ground: CarGround;
  private readonly observer: Observer<Scene> | null;

  constructor(private readonly scene: Scene) {
    this.ground = createCarGround(scene);
    this.observer = scene.onBeforeActiveMeshesEvaluationObservable.add(() => this.pack());
    scene.onDisposeObservable.addOnce(() => renderers.delete(scene));
  }

  /** `name` becomes the mesh name of a new model. */
  open(library: CarLibrary, id: string, name: string, capacity: number): CarList | null {
    const spec = library.spec(id);
    if (!spec) return null;
    let model = this.models.find(entry => entry.id === id && entry.library === library);
    if (!model) {
      const levels: CarInstances[] = [];
      for (let level = 0; level < (library.levels?.(id) ?? 1); level++) {
        const mesh = library.createMesh(
          id,
          level === 0 ? name : `${name}/${level}`,
          level,
          level === 0,
        );
        if (!mesh) return null;
        levels.push(new CarInstances(mesh, Math.min(capacity, 8 << (level * 2))));
      }
      model = { id, library, levels, lists: 0 };
      this.models.push(model);
    }
    model.lists++;
    const data = new Float32Array(Math.max(1, capacity) * CAR_FLOATS);
    const list: CarList = { spec, model, data, count: 0, eye: { x: 0, y: 0, z: 0 } };
    this.lists.add(list);
    return list;
  }

  close(list: CarList): void {
    if (!this.lists.delete(list)) return;
    const { model } = list;
    if (--model.lists > 0) return;
    this.models.splice(this.models.indexOf(model), 1);
    for (const level of model.levels) level.dispose();
    this.tidy();
  }

  addBody(body: CarBody): void {
    this.bodies.add(body);
  }

  removeBody(body: CarBody): void {
    this.bodies.delete(body);
    this.tidy();
  }

  /** The last car takes the shared parts with it. */
  private tidy(): void {
    if (this.lists.size > 0 || this.bodies.size > 0) return;
    this.scene.onBeforeActiveMeshesEvaluationObservable.remove(this.observer);
    for (const mesh of this.far.values()) mesh.dispose();
    this.far.clear();
    this.ground.dispose();
    disposePlainCarMaterial(this.scene);
    renderers.delete(this.scene);
  }

  private farMesh(kind: CarKind): CarInstances {
    let instances = this.far.get(kind);
    if (!instances) {
      const mesh = new Mesh(`cars/far-${kind}`, this.scene);
      carVertexData(kind).applyToMesh(mesh);
      mesh.material = plainCarMaterial(this.scene);
      instances = new CarInstances(mesh, 64);
      this.far.set(kind, instances);
    }
    return instances;
  }

  /** Distances grow with the picture: the same car covers more pixels there. */
  private detail(): number {
    const camera = this.scene.activeCamera;
    const height = this.scene.getEngine().getRenderHeight();
    const zoom = Math.tan(REFERENCE_FOV_RAD / 2) / Math.tan((camera?.fov ?? REFERENCE_FOV_RAD) / 2);
    const detail = (height / REFERENCE_HEIGHT_PX) * zoom;
    return Math.min(MOST_DETAIL, Math.max(LEAST_DETAIL, detail));
  }

  private visible(x: number, y: number, z: number, radius: number): boolean {
    for (const { normal, d } of this.scene.frustumPlanes ?? [])
      if (normal.x * x + normal.y * y + normal.z * z + d < -radius) return false;
    return true;
  }

  private pack(): void {
    const { scene, ground } = this;
    for (const { levels } of this.models) for (const level of levels) level.clear();
    for (const mesh of this.far.values()) mesh.clear();
    ground.clear();
    const camera = scene.activeCamera?.globalPosition;
    const detail = this.detail();
    for (const { spec, model, data, count, eye } of this.lists) {
      const { x: ex, y: ey, z: ez } = camera ?? eye;
      const reach = (detail * spec.height) / REFERENCE_CAR_HEIGHT_M;
      const radius = Math.hypot(spec.length, spec.width, spec.height) * 0.62;
      for (let i = 0; i < count; i++) {
        const at = i * CAR_FLOATS;
        const x = data[at + 12]!;
        const y = data[at + 13]!;
        const z = data[at + 14]!;
        const distance = Math.hypot(x - ex, y - ey, z - ez);
        const lights = data[at + LOOK_OFFSET + 3]! % 2 === 1;
        ground.add(data, at, spec.width / 2, spec.length / 2, spec.height, lights, distance);
        if (!this.visible(x, y + spec.height / 2, z, radius)) continue;
        let level = 0;
        while (level < LEVEL_ENDS_M.length && distance > LEVEL_ENDS_M[level]! * reach) level++;
        if (level < LEVEL_ENDS_M.length)
          model.levels[Math.min(level, model.levels.length - 1)]!.push(data, at);
        else this.pushFar(spec, data, at);
      }
    }
    for (const body of this.bodies) this.packBody(body, camera, detail);
    for (const { levels } of this.models) for (const level of levels) level.flush();
    for (const mesh of this.far.values()) mesh.flush();
    ground.flush();
  }

  private packBody(body: CarBody, camera: Vector3 | undefined, detail: number): void {
    const { mesh, size, look, dent } = body;
    if (!mesh.isEnabled()) return;
    const matrix = mesh.computeWorldMatrix().m;
    const x = matrix[12]!;
    const y = matrix[13]!;
    const z = matrix[14]!;
    const distance = camera ? Math.hypot(x - camera.x, y - camera.y, z - camera.z) : 0;
    // No light patch: the headlights of the driven car are a real light (okh-art/headlights.ts),
    // which the pages do not know.
    const patch = hasPageLight(this.scene) && look[3]! % 2 === 1;
    this.ground.add(matrix, 0, size.width / 2, size.length / 2, size.height, patch, distance);
    const near = distance < BODY_END_M * detail;
    if (mesh.isVisible !== near) mesh.isVisible = near;
    if (near || !this.visible(x, y + size.height / 2, z, size.length)) return;
    for (let i = 0; i < LOOK_OFFSET; i++) bodyRow[i] = matrix[i]!;
    bodyRow.set(look, LOOK_OFFSET);
    bodyRow.set(dent, DENT_OFFSET);
    this.pushFar(size, bodyRow, 0);
  }

  /** The silhouettes have standard sizes; the matrix is stretched to the model's. */
  private pushFar(spec: CarBody['size'], data: Float32Array, at: number): void {
    const size = CAR_DIMENSIONS[spec.kind];
    const scales = [
      spec.width / size.width,
      spec.height / size.height,
      spec.length / size.length,
    ] as const;
    for (let i = 0; i < CAR_FLOATS; i++) stretched[i] = data[at + i]!;
    for (let axis = 0; axis < 3; axis++)
      for (let c = 0; c < 3; c++) stretched[axis * 4 + c]! *= scales[axis]!;
    this.farMesh(spec.kind).push(stretched, 0);
  }
}

const stretched = new Float32Array(CAR_FLOATS);
const bodyRow = new Float32Array(CAR_FLOATS);
const renderers = new WeakMap<Scene, CarRenderer>();

/** Before the first car of a scene: draws them in place of the meshes; null takes it back. */
export function setCarRenderer(scene: Scene, renderer: CarRenderer | null): void {
  if (renderer) renderers.set(scene, renderer);
  else renderers.delete(scene);
}

export function carRenderer(scene: Scene): CarRenderer {
  let renderer = renderers.get(scene);
  if (!renderer) renderers.set(scene, (renderer = new MeshCarRenderer(scene)));
  return renderer;
}
