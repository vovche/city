// WebGL 1 has neither integer textures nor gl_VertexID. Exercise the same lists and pose rows.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import type { CrowdData } from '../../src/render/avatars/crowd-data';
import { ANCHOR_BASE, BOX_MIN, BOX_SIZE, REGION } from '../../src/render/avatars/crowd-format';
import { CROWD_PLUGIN, PALETTE_TEXEL, PRINT_TEXEL } from '../../src/render/avatars/crowd-material';
import {
  createCrowdRenderer,
  ROW_FLOATS,
  type CrowdRenderer,
} from '../../src/render/avatars/crowd-renderer';
import { fastDraws, installFastDraws } from '../../src/render/fast-draws';

// Let a second mesh follow a normal draw as it would on a device with vertex array objects.
class DrawingEngine extends NullEngine {
  constructor() {
    super();
    this._caps.vertexArrayObject = true;
  }
  override recordVertexArrayObject(): WebGLVertexArrayObject {
    return {} as WebGLVertexArrayObject;
  }
  override bindVertexArrayObject(): void {}
  override releaseVertexArrayObject(): void {}
  override drawElementsType(): void {
    this._drawCalls.addCount(1, false);
  }
}

let scene: Scene;
let people: CrowdRenderer;
const triangle = { first: 0, count: 3 };
const coarse = { first: 3, count: 3 };

beforeEach(() => {
  const engine = new DrawingEngine();
  Object.defineProperty(engine, 'webGLVersion', { value: 1 });
  scene = new Scene(engine);
  new FreeCamera('eye', new Vector3(0, 0, -10), scene);
  // A near triangle past the 16-bit boundary. Two high colour slots and a prop on the right.
  const first = 65536;
  const vertices = new Uint32Array((first + 3) * 4);
  vertices.set(
    [
      65535,
      0xff00ffff,
      ANCHOR_BASE | (5 << 5) | (8 << 10) | (4 << 15) | (42 << 20) | (15 << 26),
      170 | (2 << 8) | (21 << 13) | (1 << 19) | (1 << 20),
    ],
    first * 4,
  );
  const indices = new Uint32Array([first, first + 1, first + 2, 0, 1, 2]);
  people = createCrowdRenderer(scene, { vertices, indices } as CrowdData, {
    name: 'ped-crowd',
    rows: 2,
  });
});
afterEach(() => scene.getEngine().dispose());

test('local indices preserve a near prop in both hands and both high palette bits', () => {
  const { mesh } = people;
  people.beginList();
  people.add(triangle, 0);
  people.add(triangle, 0, true);
  people.endList();
  expect(mesh.getIndices()).toEqual(new Uint16Array([0, 1, 2, 3, 4, 5]));
  expect(mesh.getVerticesData('position')!.slice(0, 3)).toEqual(
    new Float32Array([BOX_MIN[0] + BOX_SIZE, BOX_MIN[1], BOX_MIN[2] + BOX_SIZE]),
  );
  const bones = mesh.getVerticesData('bellBones')!;
  expect(Array.from(bones.slice(0, 4))).toEqual([ANCHOR_BASE, 5, 8, REGION.glassesLens]);
  expect(bones[12]).toBe(ANCHOR_BASE + 1);
  expect(mesh.getVerticesData('bellMix')!.slice(0, 4)).toEqual(
    new Float32Array([42 / 63, 15 / 63, REGION.bagTrim, 21 / 63]),
  );
  expect(mesh.getVerticesData('bellSurface')!.slice(0, 3)).toEqual(
    new Float32Array([-1, 1, 170 / 255]),
  );
  const plugin = mesh.material!.pluginManager!.getPlugin(CROWD_PLUGIN)!;
  const vertex = Object.values(plugin.getCustomCode('vertex')!).join('\n');
  expect(vertex).not.toMatch(/gl_VertexID|usampler2D|texelFetch|uvec|>>|<</);
  expect(vertex).toContain('bellPose');
});

test('ordinary and fast draws read their own live poses, including the outfit', async () => {
  installFastDraws();
  const { mesh, rows } = people;
  people.beginList();
  people.add(triangle, 0);
  people.add(triangle, 1);
  people.endList();
  rows[0] = 10;
  rows[ROW_FLOATS] = 20;
  people.setLook(
    1,
    { palette: [0xfaedcc], pattern: 5, patternColor: 0xabcdef },
    { heightM: 2, chestM: 1.4 },
  );
  people.uploadRows(0, 2);
  people.shadows.setRows(2);
  await scene.whenReadyAsync();
  scene.render();
  scene.render();
  const shadows = people.shadows.mesh!.subMeshes[0]!.effect!;
  expect(shadows.vertexSourceCode).not.toMatch(/gl_VertexID|texelFetch/);
  const effect = mesh.subMeshes[0]!.effect!;
  expect(effect.getUniformNames()).toContain('bellPose');
  const seen: Float32Array[] = [];
  effect.setFloatArray4 = (name, values) => {
    if (name === 'bellPose') seen.push(new Float32Array(values));
    return effect;
  };
  const followers = fastDraws.followers;
  scene.render();
  expect(fastDraws.followers - followers).toBe(1);
  rows[ROW_FLOATS] = 30;
  people.uploadRows(1, 2);
  scene.render();
  expect(seen.map(row => row[0])).toEqual([10, 20, 10, 30]);
  expect(seen[1]![PALETTE_TEXEL * 4]).toBe(0xfaedcc);
  expect(seen[1]!.slice(PRINT_TEXEL * 4, PRINT_TEXEL * 4 + 4)).toEqual(
    new Float32Array([5, 0xabcdef, 0.5, 1.4]),
  );
});

test('only a changed list replaces geometry, and hidden rows follow their parent', () => {
  const { mesh } = people;
  people.beginList();
  people.add(triangle, 0);
  people.add(triangle, 1);
  people.endList();
  const next = mesh.getChildMeshes()[0] as Mesh;
  const buffer = mesh.getVertexBuffer('position');
  people.beginList();
  people.add(triangle, 0);
  people.add(coarse, 1);
  people.endList();
  expect(mesh.getVertexBuffer('position')).toBe(buffer);
  expect(next.getVerticesData('position')![0]).toBe(BOX_MIN[0]);
  mesh.setEnabled(false);
  expect(next.isEnabled()).toBe(false);
  mesh.setEnabled(true);
  people.beginList();
  people.add(triangle, 0);
  people.endList();
  expect(next.isVisible).toBe(false);
  people.dispose();
  expect(scene.meshes).toHaveLength(0);
});

test('the shadow tracks a moving player even if visibility has not changed', () => {
  const shadow = people.shadows.mesh!;
  people.shadows.setRows(1);
  people.setGround(0, 1, 2, 3, 0.5);
  people.uploadRows(0, 1);
  expect(shadow.subMeshes[0]!.indexCount).toBe(6);
  expect(shadow.subMeshes[0]!.getBoundingInfo().boundingSphere).toBeDefined();
  expect(shadow.getVerticesData('bellGround')!.slice(12, 16)).toEqual(
    new Float32Array([1, 2, 3, 0.5]),
  );
  people.setGround(0, 4, 5, 6, 0.25);
  people.uploadRows(0, 1);
  expect(shadow.getVerticesData('bellGround')!.slice(0, 4)).toEqual(
    new Float32Array([4, 5, 6, 0.25]),
  );
  people.shadows.setRows(0);
  expect(shadow.isVisible).toBe(false);
});
