import { expect, test } from 'bun:test';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Constants } from '@babylonjs/core/Engines/constants';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { createBridgeRailings } from '../../src/render/bridge-railings';
import { railingGeometry } from '../../src/render/bridge-railing-geometry';
import { assertRebuiltMesh, snapshotMesh } from './geometry-helpers';

const run = (x: number) => [x, 0, 0, x + 4, 0, 0, x + 8, 1, 0, x + 12, 1, 0];
function fixture() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const camera = new FreeCamera('view', new Vector3(6, 2, 20), scene);
  scene.activeCamera = camera;
  const rails = createBridgeRailings(scene, [run(0), run(-1000)]);
  const mesh = (i: number) => scene.getMeshByName('bridge-railing-' + i) as Mesh | null;
  const view = (x: number) => {
    camera.position.set(x, 2, 20);
    camera.setTarget(new Vector3(x, 0, 0));
    scene.render();
  };
  return {
    scene,
    camera,
    rails,
    mesh,
    view,
    dispose() {
      rails.dispose();
      scene.dispose();
      engine.dispose();
    },
  };
}

test('the first frame after a camera jump can draw the entire nearby railing', () => {
  const { scene, camera, mesh, view, dispose } = fixture();
  try {
    view(6);
    const first = mesh(0)!;
    expect(scene.getActiveMeshes().contains(first)).toBe(true);
    expect(mesh(1)).toBeNull();
    expect(first.isPickable).toBe(false);
    expect(first.isWorldMatrixFrozen).toBe(true);
    expect(first.material?.backFaceCulling).toBe(false);
    expect(first.material?.sideOrientation).toBe(
      Constants.MATERIAL_CounterClockWiseSideOrientation,
    );
    view(-994);
    expect(scene.getActiveMeshes().contains(mesh(1)!)).toBe(true);
    expect(first.getLOD(camera)).toBeNull();
    view(6);
    expect(mesh(0)).toBe(first);
    expect(scene.meshes).toHaveLength(2);
  } finally {
    dispose();
  }
});

test('cuts before first sight and a later repair preserve the shape and normals', () => {
  const { mesh, rails, view, dispose } = fixture();
  try {
    view(6);
    expect(rails.cut(-994, 0)).toEqual({ from: [-996, 0, 0], to: [-992, 1, 0] });
    expect(rails.cut(-994, 0)).toBeNull();
    expect(mesh(1)).toBeNull();
    view(-994);
    const cut = mesh(1)!;
    const west = railingGeometry(run(-1000).slice(0, 6));
    const east = railingGeometry(run(-1000).slice(6));
    expect(Array.from(cut.getVerticesData(VertexBuffer.PositionKind)!)).toEqual([
      ...west.positions,
      ...east.positions,
    ]);
    expect(Array.from(cut.getIndices()!)).toEqual([
      ...west.indices,
      ...east.indices.map(i => i + west.positions.length / 3),
    ]);
    rails.mend(-994, 0);
    expect(cut.isDisposed()).toBe(true);
    const snapshot = snapshotMesh(mesh(1)!);
    rails.cut(-998, 0);
    rails.cut(-990, 0);
    rails.mend(-998, 0);
    rails.mend(-990, 0);
    assertRebuiltMesh(snapshot, mesh(1)!, { isPickable: false });
  } finally {
    dispose();
  }
});

test('orthographic cameras use their normal LOD rule and can see distant railings', () => {
  const { scene, camera, mesh, view, dispose } = fixture();
  try {
    camera.mode = Constants.ORTHOGRAPHIC_CAMERA;
    camera.orthoLeft = -1500;
    camera.orthoRight = 1500;
    camera.orthoTop = 100;
    camera.orthoBottom = -100;
    view(6);
    expect(scene.getActiveMeshes().contains(mesh(1)!)).toBe(true);
    expect(mesh(1)!.getLOD(camera)).toBe(mesh(1));
  } finally {
    dispose();
  }
});

test('disposal removes pending runs even if their first view arrives later', () => {
  const { scene, view, rails, dispose } = fixture();
  try {
    view(6);
    rails.dispose();
    view(-994);
    expect(scene.meshes).toHaveLength(0);
    expect(scene.materials).not.toContain(rails.iron);
  } finally {
    dispose();
  }
});
