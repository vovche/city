// Live ground-surface probe for city pedestrians and the on-foot player: casts
// vertical rays against rendered ground tile meshes to classify materials
// (walkable sidewalk/path vs carriageway asphalt) and read visible surface height.
import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Material } from '@babylonjs/core/Materials/material';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';

export type GroundClass = 'walkable' | 'blocked' | 'other';
type GroundKind = 'walkable' | 'blocked' | 'bare' | 'excluded' | 'none';

const BLOCKED_SURFACE =
  /asphalt|road_major|road_minor|road_service|road_dirt|road_gravel|road_marking|shoulder_dirt|yard_asphalt|\[ground:(?:asphalt-road|asphalt-plain|marking)\]/;
const WALKABLE_SURFACE =
  /sidewalk|footway|footpath|pedestrian|\[ground:paving\]|(?:^|[^a-z])(?:path|house_path|path_river_dirt|path_river_gravel|steps)(?:[^a-z]|$)/;
const EXCLUDED_SURFACE = /green_grass|green_meadow|water|river_|tree_|lawn/;
const BARE_SURFACE =
  /terrain|ground_sand|ground_dirt|ground_wet_bank|shoulder_dirt|(?:^|[^a-z])ground_(?:detail|zone|sand|dirt)/;

/** Classifies a ground material from its name and texture label. */
export function classifyGroundKind(materialName: string, textureLabel = ''): GroundKind {
  const text = `${materialName} ${textureLabel}`.toLowerCase();
  if (EXCLUDED_SURFACE.test(text)) return 'excluded';
  if (BLOCKED_SURFACE.test(text)) return 'blocked';
  if (WALKABLE_SURFACE.test(text)) return 'walkable';
  if (BARE_SURFACE.test(text)) return 'bare';
  return 'none';
}

export function classifyGroundLabel(materialName: string, textureLabel = ''): GroundClass {
  const kind = classifyGroundKind(materialName, textureLabel);
  return kind === 'walkable' || kind === 'blocked' ? kind : 'other';
}

function textureText(material: Material): string {
  const texture = (material as StandardMaterial).diffuseTexture as
    ({ name?: string | null; url?: string | null } & object) | null | undefined;
  if (!texture) return '';
  return `${texture.name ?? ''} ${texture.url ?? ''}`;
}

function materialOf(mesh: { material: Material | Material[] | null }): Material | null {
  const material = mesh.material;
  if (!material) return null;
  return Array.isArray(material) ? (material[0] ?? null) : material;
}

const RAY_LENGTH_M = 2400;
const RAY_START_Y_M = 1200;
const CELL_M = 0.5;
const CACHE_LIMIT = 8192;

export interface GroundProbe {
  /** True when the top visible ground at (x, z) is a sidewalk/footway/path. */
  isWalkable(x: number, z: number): boolean;
  /** Visible ground surface height (roads, paving, dirt, tracks), or null. */
  surfaceYAt(x: number, z: number): number | null;
}

interface CellSample {
  kind: GroundKind;
  y: number | null;
}

let sharedProbeScene: WeakMap<Scene, GroundProbe> | null = null;

/**
 * Returns a cached ground probe backed by downward ray picks against the loaded
 * rendered ground meshes. Heights are sampled on a 0.5 m grid and interpolated.
 */
export function createGroundProbe(scene: Scene): GroundProbe {
  sharedProbeScene ??= new WeakMap();
  const shared = sharedProbeScene.get(scene);
  if (shared) return shared;
  const ray = new Ray(Vector3.Zero(), new Vector3(0, -1, 0), RAY_LENGTH_M);
  const cache = new Map<string, CellSample>();
  const materialKinds = new WeakMap<Material, GroundKind>();
  const predicate = (mesh: {
    isEnabled?: () => boolean;
    isVisible?: boolean;
    material: Material | Material[] | null;
  }): boolean => {
    if (mesh.isEnabled && !mesh.isEnabled()) return false;
    if (mesh.isVisible === false) return false;
    const material = materialOf(mesh);
    if (!material) return false;
    let kind = materialKinds.get(material);
    if (kind === undefined) {
      kind = classifyGroundKind(material.name ?? '', textureText(material));
      materialKinds.set(material, kind);
    }
    return kind !== 'none';
  };
  const cellAt = (ix: number, iz: number): CellSample => {
    const key = `${ix},${iz}`;
    const cached = cache.get(key);
    if (cached) return cached;
    const x = ix * CELL_M;
    const z = iz * CELL_M;
    ray.origin.set(x, RAY_START_Y_M, z);
    ray.direction.set(0, -1, 0);
    ray.length = RAY_LENGTH_M;
    const hit = scene.pickWithRay(ray, predicate);
    let sample: CellSample = { kind: 'none', y: null };
    if (hit?.hit && hit.pickedMesh && hit.pickedPoint) {
      const material = materialOf(hit.pickedMesh);
      const kind = material
        ? (materialKinds.get(material) ??
          classifyGroundKind(material.name ?? '', textureText(material)))
        : 'none';
      sample = { kind, y: hit.pickedPoint.y };
    }
    if (cache.size >= CACHE_LIMIT) cache.clear();
    cache.set(key, sample);
    return sample;
  };
  const nearest = (x: number, z: number): CellSample => {
    const ix = Math.round(x / CELL_M);
    const iz = Math.round(z / CELL_M);
    return cellAt(ix, iz);
  };
  const isWalkable = (x: number, z: number): boolean => {
    const sample = nearest(x, z);
    return sample.kind === 'walkable' && sample.y !== null;
  };
  const surfaceYAt = (x: number, z: number): number | null => {
    const gx = x / CELL_M;
    const gz = z / CELL_M;
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const a = cellAt(ix, iz);
    const b = cellAt(ix + 1, iz);
    const c = cellAt(ix, iz + 1);
    const d = cellAt(ix + 1, iz + 1);
    const natural = (s: CellSample): boolean =>
      s.y !== null && s.kind !== 'excluded' && s.kind !== 'none';
    if (natural(a) && natural(b) && natural(c) && natural(d)) {
      const y0 = a.y! + (b.y! - a.y!) * fx;
      const y1 = c.y! + (d.y! - c.y!) * fx;
      return y0 + (y1 - y0) * fz;
    }
    const samples = [a, b, c, d];
    let pick: CellSample | null = null;
    let bestDist = Infinity;
    const corners: [number, number][] = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ];
    for (let i = 0; i < 4; i++) {
      const s = samples[i]!;
      if (!natural(s)) continue;
      const dist = Math.hypot(corners[i]![0]! - fx, corners[i]![1]! - fz);
      if (dist < bestDist) {
        bestDist = dist;
        pick = s;
      }
    }
    return pick ? pick.y : null;
  };
  const probe: GroundProbe = { isWalkable, surfaceYAt };
  sharedProbeScene.set(scene, probe);
  return probe;
}

/** Cached walkability-only view of the scene ground probe. */
export function createGroundWalkabilityProbe(scene: Scene): (x: number, z: number) => boolean {
  const probe = createGroundProbe(scene);
  return probe.isWalkable;
}
