// Short sloped approaches on local streets. Paint and contact use the same triangles.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { buildGroundTile } from '../drive/surface-arrays';
import type { SurfaceIndex } from '../drive/surface-index';
import { ZEBRA_HALF_M, type Bump } from '../drive/speed-bumps';
import type { CityRenderer } from './city/city-renderer-api';
import { crossingPage } from './city/ground/raised-page';
import { crossingGrid, AMBER_END_M, AMBER_START_M, type CrossingGrid } from './crossing-grid';

const DRAW_M = 145;
const ROAD = [0.105, 0.115, 0.13, 1];
const WHITE = [0.94, 0.94, 0.85, 1];
const AMBER = [1, 0.58, 0.025, 1];

/** The classic renderer needs separate corners for the three colours. */
function crossingMesh(scene: Scene, grid: CrossingGrid, name: string) {
  const pos: number[] = [],
    indices: number[] = [],
    colors: number[] = [];
  const { indices: order, positions, profile, cells } = grid;
  let next = 0;
  for (let i = 0; i < cells; i++) {
    const stripe = i % 4 === 1 || i % 4 === 2;
    for (let k = 1; k < profile.length; k++) {
      const middle = Math.abs((profile[k - 1]! + profile[k]!) * 0.5);
      const colour = !stripe
        ? ROAD
        : middle < ZEBRA_HALF_M
          ? WHITE
          : middle > ZEBRA_HALF_M + AMBER_START_M && middle < ZEBRA_HALF_M + AMBER_END_M
            ? AMBER
            : ROAD;
      const at = pos.length / 3;
      for (const corner of [0, 1, 2, 5]) {
        const v = order[next + corner]! * 3;
        pos.push(positions[v]!, positions[v + 1]!, positions[v + 2]!);
        colors.push(...colour);
      }
      indices.push(at, at + 1, at + 2, at, at + 2, at + 3);
      next += 6;
    }
  }
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = pos;
  data.indices = indices;
  data.colors = colors;
  const normals: number[] = [];
  VertexData.ComputeNormals(pos, indices, normals);
  data.normals = normals;
  data.applyToMesh(mesh);
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  return mesh;
}

interface Active {
  id: string;
  mesh: Mesh | null;
}

export function drawCrossings(
  scene: Scene,
  ground: SurfaceIndex,
  tables: Bump[],
  near: (x: number, z: number) => boolean,
  city?: Pick<CityRenderer, 'put' | 'remove'>,
) {
  let material: StandardMaterial | null = null;
  const live = new Map<Bump, Active>();
  function remove(b: Bump, { id, mesh }: Active) {
    live.delete(b);
    b.active = false;
    ground.removeTile(id);
    if (mesh) mesh.dispose();
    else city?.remove(id);
  }
  async function add(b: Bump, grid: CrossingGrid) {
    const id = `raised-zebra/${b.x}/${b.z}`;
    const current: Active = { id, mesh: null };
    live.set(b, current);
    const wanted = () => live.get(b) === current;
    if (city && ground.installPreparedTile) {
      try {
        const surface = buildGroundTile([
          { material: 'road_minor', positions: grid.positions, indices: grid.indices },
        ]);
        const shown = await city.put(crossingPage(id, b, grid), wanted, () => {
          ground.installPreparedTile!(id, surface);
          b.active = true;
        });
        if (shown || !wanted()) return;
      } catch (error) {
        if (!wanted()) return;
        city.remove(id);
        console.warn('Піднятий перехід', error);
      }
    }
    if (!material) {
      material = new StandardMaterial('road_minor', scene);
      material.backFaceCulling = false;
      material.specularColor = new Color3(0.06, 0.06, 0.06);
    }
    const mesh = crossingMesh(scene, grid, id);
    current.mesh = mesh;
    mesh.material = material;
    ground.addTile(id, [mesh]);
    b.active = true;
  }
  const tick = scene.onBeforeRenderObservable.add(() => {
    const eye = scene.activeCamera?.globalPosition;
    if (!eye) return;
    for (const b of tables) {
      const current = live.get(b);
      if (Math.hypot(b.x - eye.x, b.z - eye.z) > DRAW_M || !near(b.x, b.z)) {
        if (current) remove(b, current);
      } else if (!current && ground.kindAt?.(b.x, b.z) === 'asphalt') {
        const grid = crossingGrid(ground, b);
        if (grid) void add(b, grid);
      }
    }
  });
  return () => {
    scene.onBeforeRenderObservable.remove(tick);
    for (const [b, current] of live) remove(b, current);
    material?.dispose();
  };
}
