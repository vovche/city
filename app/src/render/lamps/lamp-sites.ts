// Where the street lamps of the loaded city stand. The map has no list of them: the generator
// draws every lamp head as one small box of the material `lamp_head`, so the boxes tell.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';

const LAMP_MATERIAL = 'lamp_head';
/** Vertices closer than this belong to one lamp head (it is 0.6 m long), m. */
const HEAD_SPAN_M = 1.5;

export interface LampSite {
  x: number;
  y: number;
  z: number;
}

/** Middle points of the lamp heads in a vertex soup (xyz triples). */
export function lampHeads(positions: ArrayLike<number>): LampSite[] {
  const heads: { min: number[]; max: number[] }[] = [];
  const cells = new Map<string, { min: number[]; max: number[] }>();
  for (let i = 0; i + 2 < positions.length; i += 3) {
    const at = [positions[i]!, positions[i + 1]!, positions[i + 2]!];
    const cx = Math.floor(at[0]! / HEAD_SPAN_M);
    const cz = Math.floor(at[2]! / HEAD_SPAN_M);
    let head: { min: number[]; max: number[] } | undefined;
    for (let dx = -1; dx <= 1 && !head; dx++)
      for (let dz = -1; dz <= 1 && !head; dz++) head = cells.get(`${cx + dx}:${cz + dz}`);
    if (!head) heads.push((head = { min: [...at], max: [...at] }));
    cells.set(`${cx}:${cz}`, head);
    for (let axis = 0; axis < 3; axis++) {
      head.min[axis] = Math.min(head.min[axis]!, at[axis]!);
      head.max[axis] = Math.max(head.max[axis]!, at[axis]!);
    }
  }
  return heads.map(({ min, max }) => ({
    x: (min[0]! + max[0]!) / 2,
    y: (min[1]! + max[1]!) / 2,
    z: (min[2]! + max[2]!) / 2,
  }));
}

/** Lamps that were knocked over: their heads by the key of the lamp. */
interface FallenLamps {
  readonly heads: Map<string, readonly LampSite[]>;
  revision: number;
}
const fallenByScene = new WeakMap<Scene, FallenLamps>();
const fallenIn = (scene: Scene): FallenLamps => {
  let fallen = fallenByScene.get(scene);
  if (!fallen) fallenByScene.set(scene, (fallen = { heads: new Map(), revision: 0 }));
  return fallen;
};

/** Takes the light of a knocked-over lamp away; `heads` null gives it back. */
export function setLampDown(scene: Scene, key: string, heads: readonly LampSite[] | null): void {
  const fallen = fallenIn(scene);
  if (heads?.length) fallen.heads.set(key, heads);
  else if (!fallen.heads.delete(key)) return;
  fallen.revision++;
}

/** Scenes whose light has the headlights of the cars in it (render/city/night). */
const carLit = new WeakSet<Scene>();
export const lightsCars = (scene: Scene): boolean => carLit.has(scene);
export const setLightsCars = (scene: Scene): void => void carLit.add(scene);

export interface FallenLights {
  /** Counts up with every change. */
  readonly revision: number;
  /** Whatever shone at this place lies on the ground. */
  hides(x: number, z: number): boolean;
}

/** What `setLampDown` has taken out of a scene. */
export function fallenLights(scene: Scene): FallenLights {
  const fallen = fallenIn(scene);
  return {
    get revision() {
      return fallen.revision;
    },
    hides(x, z) {
      for (const heads of fallen.heads.values())
        for (const head of heads) if (Math.hypot(head.x - x, head.z - z) < HEAD_SPAN_M) return true;
      return false;
    },
  };
}

/** Pieces that fly about keep the material of the lamp head, but are no lamp. */
const isDebris = ({ metadata }: AbstractMesh): boolean =>
  (metadata as { debris?: boolean } | null | undefined)?.debris === true;

export interface LampSites {
  /** A lamp fell or stands again: do not wait with `refresh`. */
  outdated(): boolean;
  /** Looks for lamp meshes that came or went; returns whether the list changed. */
  refresh(): boolean;
  list(): readonly LampSite[];
}

export function createLampSites(scene: Scene): LampSites {
  const byMesh = new Map<AbstractMesh, LampSite[]>();
  /** Every lamp of the loaded tiles once, and those of them that shine. */
  let known: LampSite[] = [];
  let shining: LampSite[] = [];
  const fallen = fallenLights(scene);
  let seenRevision = 0;
  const read = (mesh: AbstractMesh): LampSite[] => {
    const positions = mesh.getVerticesData('position');
    if (!positions) return [];
    const m = mesh.computeWorldMatrix(true).m;
    const world = new Float32Array(positions.length);
    for (let i = 0; i + 2 < positions.length; i += 3) {
      const x = positions[i]!;
      const y = positions[i + 1]!;
      const z = positions[i + 2]!;
      for (let r = 0; r < 3; r++)
        world[i + r] = m[r]! * x + m[r + 4]! * y + m[r + 8]! * z + m[r + 12]!;
    }
    return lampHeads(world);
  };
  return {
    outdated: () => seenRevision !== fallen.revision,
    refresh() {
      const fell = seenRevision !== fallen.revision;
      seenRevision = fallen.revision;
      let changed = false;
      for (const mesh of byMesh.keys())
        if (mesh.isDisposed()) {
          byMesh.delete(mesh);
          changed = true;
        }
      for (const mesh of scene.meshes) {
        if (mesh.material?.name !== LAMP_MATERIAL || byMesh.has(mesh) || isDebris(mesh)) continue;
        byMesh.set(mesh, read(mesh));
        changed = true;
      }
      if (!changed && !fell) return false;
      if (changed) {
        // A tile and its far twin, or a merged stand-in, may carry the same lamp.
        const unique = new Map<string, LampSite>();
        for (const sites of byMesh.values())
          for (const site of sites)
            unique.set(`${Math.round(site.x / 2)}:${Math.round(site.z / 2)}`, site);
        known = [...unique.values()];
      }
      shining = fallen.revision ? known.filter(({ x, z }) => !fallen.hides(x, z)) : known;
      return true;
    },
    list: () => shining,
  };
}
