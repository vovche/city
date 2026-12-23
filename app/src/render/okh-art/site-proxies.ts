// Draw-call stand-ins for the original parts of marked NB3 sites: one mesh per (tile, material,
// render state) with a fixed index range per part. A replaced, culled or disabled part only has
// its range collapsed. models.ts hides exactly the parts with live ranges, so each is drawn once.
// Stand-ins are unpickable and cast no shadows (the city has no casters).
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { isFacadeMaterial } from '../facade-plugin';

export const STANDIN_PREFIX = 'okh-standin/';
/** Source vertices merged per update; one group is always allowed to finish. */
const BUILD_VERTICES = 20000;
const KINDS = new Set(['position', 'normal', 'uv']);

export interface StandinPart {
  name: string;
  sourceId: number;
  /** Index range [start, end) of the stand-in; degenerate while `live` is false. */
  start: number;
  end: number;
  /** First vertex in the stand-in; source index i maps to vertexStart + i. */
  vertexStart: number;
  live: boolean;
}

interface Batch {
  mesh: Mesh;
  source: Uint32Array;
  indices: Uint32Array;
  parts: StandinPart[];
  ready: boolean;
}

interface Group {
  tile: string;
  material: StandardMaterial;
  members: Mesh[];
  batch?: Batch;
  unwatch: (() => void)[];
}

/** Positive uniform scale and translation only: normals and winding stay as exported. */
function placement(mesh: Mesh) {
  const m = mesh.computeWorldMatrix(true).m;
  const s = m[0]!;
  const off = [m[1], m[2], m[3], m[4], m[6], m[7], m[8], m[9], m[11]];
  if (!(s > 0) || m[5] !== s || m[10] !== s || m[15] !== 1 || off.some(v => v !== 0)) return null;
  return { scale: s, x: m[12]!, y: m[13]!, z: m[14]! };
}

function safe(mesh: AbstractMesh): mesh is Mesh {
  if (!(mesh instanceof Mesh) || mesh.isDisposed()) return false;
  const material = mesh.material;
  const kinds = mesh.getVerticesDataKinds();
  return (
    material instanceof StandardMaterial &&
    // The facade shader reads the ground height from each mesh's own bounds.
    !isFacadeMaterial(material) &&
    !material.needAlphaBlending() &&
    !material.animations?.length &&
    !mesh.animations?.length &&
    !mesh.skeleton &&
    !mesh.morphTargetManager &&
    !mesh.hasInstances &&
    !mesh.hasThinInstances &&
    !mesh.hasLODLevels &&
    !mesh.billboardMode &&
    !mesh.renderOutline &&
    !mesh.renderOverlay &&
    !mesh.getChildren().length &&
    mesh.subMeshes?.length === 1 &&
    kinds.includes('position') &&
    kinds.includes('normal') &&
    kinds.every(kind => KINDS.has(kind)) &&
    !!placement(mesh)
  );
}

/** Everything a draw of this mesh depends on besides its geometry. */
function stateKey(mesh: Mesh) {
  return [
    mesh.material!.uniqueId,
    mesh.getVerticesDataKinds().sort().join(),
    mesh.sideOrientation,
    mesh.overrideMaterialSideOrientation,
    mesh.receiveShadows,
    mesh.layerMask,
    mesh.renderingGroupId,
    mesh.applyFog,
    mesh.lightSources.map(light => light.uniqueId).join(),
  ].join('|');
}

export function createSiteProxies(scene: Scene) {
  let groups = new Map<string, Group>();
  /** Draw state at grouping time; only these change on a live static part. */
  const seen = new Map<Mesh, [Mesh['material'], boolean, number]>();
  let parts: readonly AbstractMesh[] = [];
  let tiles = new Map<AbstractMesh, string>();

  function release(group: Group) {
    for (const stop of group.unwatch) stop();
    group.unwatch = [];
    group.batch?.mesh.dispose(false, false);
    group.batch = undefined;
  }

  /** A source left the scene: give its neighbours back before the next frame and free the
   * material reference, so tile unloading can dispose it. */
  function drop(id: string, group: Group) {
    group.batch?.parts.forEach((part, i) => {
      const mesh = group.members[i]!;
      if (part.live && !mesh.isDisposed()) mesh.visibility = 1;
    });
    release(group);
    groups.delete(id);
  }

  /** Regroups after a tile change. Unchanged groups keep their geometry. */
  function collect(next: readonly AbstractMesh[], tileOf: Map<AbstractMesh, string>) {
    parts = next;
    tiles = tileOf;
    seen.clear();
    const found = new Map<string, Mesh[]>();
    const casters = new Set<AbstractMesh>();
    for (const light of scene.lights)
      for (const generator of light.getShadowGenerators()?.values() ?? [])
        for (const mesh of generator.getShadowMap()?.renderList ?? []) casters.add(mesh);
    for (const mesh of parts) {
      if (!safe(mesh) || casters.has(mesh)) continue;
      seen.set(mesh, [mesh.material, mesh.receiveShadows, mesh.layerMask]);
      const id = (tiles.get(mesh) ?? '') + '|' + stateKey(mesh);
      let list = found.get(id);
      if (!list) found.set(id, (list = []));
      list.push(mesh);
    }
    const previous = groups;
    groups = new Map();
    for (const [id, members] of found) {
      if (members.length < 2) continue;
      const old = previous.get(id);
      if (
        old &&
        old.members.length === members.length &&
        old.members.every((m, i) => m === members[i])
      ) {
        previous.delete(id);
        groups.set(id, old);
        continue;
      }
      const group: Group = {
        tile: tiles.get(members[0]!) ?? '',
        material: members[0]!.material as StandardMaterial,
        members,
        unwatch: [],
      };
      for (const mesh of members) {
        const observer = mesh.onDisposeObservable.add(() => drop(id, group));
        group.unwatch.push(() => mesh.onDisposeObservable.remove(observer));
      }
      groups.set(id, group);
    }
    for (const group of previous.values()) release(group);
  }

  function build(group: Group): Batch {
    const origin = placement(group.members[0]!)!;
    const counts = group.members.map(m => m.getTotalVertices());
    const vertices = counts.reduce((a, b) => a + b, 0);
    const positions = new Float32Array(vertices * 3);
    const normals = new Float32Array(vertices * 3);
    const uvs = group.members[0]!.isVerticesDataPresent('uv')
      ? new Float32Array(vertices * 2)
      : null;
    const source: number[] = [];
    const ranges: StandinPart[] = [];
    let vertex = 0;
    group.members.forEach((mesh, i) => {
      const { scale, x, y, z } = placement(mesh)!;
      const local = mesh.getVerticesData('position')!;
      for (let v = 0, at = vertex * 3; v < counts[i]! * 3; v += 3, at += 3) {
        positions[at] = local[v]! * scale + (x - origin.x);
        positions[at + 1] = local[v + 1]! * scale + (y - origin.y);
        positions[at + 2] = local[v + 2]! * scale + (z - origin.z);
      }
      normals.set(mesh.getVerticesData('normal')!, vertex * 3);
      uvs?.set(mesh.getVerticesData('uv')!, vertex * 2);
      const start = source.length;
      for (const index of mesh.getIndices()!) source.push(index + vertex);
      ranges.push({
        name: mesh.name,
        sourceId: mesh.uniqueId,
        start,
        end: source.length,
        vertexStart: vertex,
        live: true,
      });
      vertex += counts[i]!;
    });
    const first = group.members[0]!;
    const mesh = new Mesh(STANDIN_PREFIX + group.tile + '/' + group.material.name, scene);
    const data = new VertexData();
    data.positions = positions;
    data.normals = normals;
    if (uvs) data.uvs = uvs;
    data.applyToMesh(mesh);
    const indices = Uint32Array.from(source);
    mesh.setIndices(indices.slice(), vertices, true);
    mesh.position = new Vector3(origin.x, origin.y, origin.z);
    mesh.material = group.material;
    mesh.sideOrientation = first.sideOrientation;
    mesh.overrideMaterialSideOrientation = first.overrideMaterialSideOrientation;
    mesh.receiveShadows = first.receiveShadows;
    mesh.layerMask = first.layerMask;
    mesh.renderingGroupId = first.renderingGroupId;
    mesh.applyFog = first.applyFog;
    mesh.isPickable = false;
    mesh.metadata = {
      okhStandin: { tile: group.tile, material: group.material.name, parts: ranges },
    };
    mesh.freezeWorldMatrix();
    mesh.doNotSyncBoundingInfo = true;
    mesh.setEnabled(false);
    return { mesh, source: Uint32Array.from(source), indices, parts: ranges, ready: false };
  }

  function write(batch: Batch, live: boolean[]) {
    let changed = false;
    batch.parts.forEach((part, i) => {
      if (part.live === live[i]) return;
      part.live = live[i]!;
      changed = true;
      if (part.live) batch.indices.set(batch.source.subarray(part.start, part.end), part.start);
      else batch.indices.fill(part.vertexStart, part.start, part.end);
    });
    if (changed) batch.mesh.updateIndices(batch.indices);
  }

  /**
   * Updates the stand-ins and returns the originals they draw now. `replaced` parts are drawn by
   * a hero model, `concealed` ones have zero visibility because of the owner. The caller must hide
   * the result and show every other concealed part before the next render.
   */
  function apply(
    replaced: ReadonlySet<AbstractMesh>,
    concealed: ReadonlySet<AbstractMesh>,
    off: boolean,
  ) {
    for (const [mesh, [material, shadows, mask]] of seen)
      if (
        !mesh.isDisposed() &&
        (mesh.material !== material || mesh.receiveShadows !== shadows || mesh.layerMask !== mask)
      ) {
        collect(parts, tiles);
        break;
      }
    const drawn: Mesh[] = [];
    let budget = BUILD_VERTICES;
    let pending = false;
    for (const group of groups.values()) {
      const live = group.members.map(
        mesh =>
          !off &&
          !replaced.has(mesh) &&
          mesh.isEnabled() &&
          mesh.isVisible &&
          (mesh.visibility === 1 || concealed.has(mesh)),
      );
      // One part alone costs one draw either way.
      const wanted = live.filter(Boolean).length > 1;
      if (wanted && !group.batch) {
        if (budget <= 0) {
          pending = true;
          continue;
        }
        group.batch = build(group);
        budget -= group.batch.mesh.getTotalVertices();
      }
      const batch = group.batch;
      if (!batch) continue;
      if (wanted) batch.ready ||= batch.mesh.isReady(true);
      const show = wanted && batch.ready;
      if (show) {
        write(batch, live);
        group.members.forEach((mesh, i) => live[i] && drawn.push(mesh));
      }
      batch.mesh.setEnabled(show);
    }
    return { drawn, pending };
  }

  function clear() {
    for (const group of groups.values()) release(group);
    groups.clear();
    seen.clear();
    parts = [];
    tiles.clear();
  }

  return { collect, apply, clear };
}
