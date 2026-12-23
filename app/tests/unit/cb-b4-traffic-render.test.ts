import { afterEach, describe, expect, test } from 'bun:test';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import type { Street } from '../../src/build/road-source';
import { glyphLength } from '../../src/build/traffic-preview';
import { TRAFFIC_MESH_NAME, TrafficPreviewLayer } from '../../src/build/traffic-preview-render';

const ROADS: Street[] = [
  {
    id: 'osm/1',
    kind: 'residential',
    name: '',
    pts: [
      [-200, 0],
      [0, 0],
      [200, 0],
    ],
  },
  {
    id: 'osm/2',
    kind: 'residential',
    name: '',
    pts: [
      [0, 0],
      [0, 150],
    ],
  },
];
const VIEW = { x: 0, z: 0, radius: 300 };

let engine: NullEngine | undefined;
afterEach(() => engine?.dispose());
function setup() {
  engine = new NullEngine();
  const scene = new Scene(engine);
  const layer = new TrafficPreviewLayer(scene, () => 10, { maxCars: 32, densityPerKm: 60 });
  const mesh = () => scene.getMeshByName(TRAFFIC_MESH_NAME) as Mesh | null;
  return { scene, layer, mesh };
}

describe('B4 traffic layer', () => {
  test('a hidden layer builds and draws nothing', () => {
    const { layer, mesh } = setup();
    layer.setNetwork(ROADS);
    layer.update(0.05, VIEW);
    expect(layer.sim.network).toBeNull();
    expect(mesh()).toBeNull();
  });

  test('one mesh draws every car as an arrow on its pose', () => {
    const { scene, layer, mesh } = setup();
    layer.setEnabled(true);
    layer.setNetwork(ROADS);
    for (let i = 0; i < 20; i++) layer.update(0.05, VIEW);
    const m = mesh()!;
    expect(scene.meshes.filter(x => x.name.startsWith('edit/traffic')).length).toBe(1);
    expect(m.getTotalVertices()).toBe(32 * 10);
    expect(m.isEnabled()).toBe(true);
    const pos = m.getVerticesData(VertexBuffer.PositionKind)!;
    const col = m.getVerticesData(VertexBuffer.ColorKind)!;
    const i = layer.sim.cars.findIndex(c => c.active && c.age > 0.5);
    expect(i).toBeGreaterThanOrEqual(0);
    const car = layer.sim.cars[i]!;
    const nose = (i * 10 + 8) * 3; // body pentagon, vertex 3
    const reach = glyphLength(VIEW.radius) / 2;
    expect(pos[nose]).toBeCloseTo(car.x + car.hx * reach, 4);
    expect(pos[nose + 1]).toBeCloseTo(10.8, 4);
    expect(pos[nose + 2]).toBeCloseTo(car.z + car.hz * reach, 4);
    expect(col[(i * 10 + 5) * 4 + 3]).toBe(1);
  });

  test('hiding stops the simulation; dispose frees mesh and material', () => {
    const { scene, layer, mesh } = setup();
    layer.setEnabled(true);
    layer.setNetwork(ROADS);
    layer.update(0.05, VIEW);
    layer.setEnabled(false);
    expect(mesh()!.isEnabled()).toBe(false);
    const at = JSON.stringify(layer.sim.cars);
    layer.update(0.05, VIEW);
    expect(JSON.stringify(layer.sim.cars)).toBe(at);
    layer.setNetwork([ROADS[0]!]);
    expect(layer.sim.network!.edgeCount).toBe(6);
    layer.setEnabled(true);
    layer.update(0.05, VIEW);
    expect(layer.sim.network!.edgeCount).toBe(4);
    layer.dispose();
    expect(mesh()).toBeNull();
    expect(scene.materials.some(m => m.name.startsWith(TRAFFIC_MESH_NAME))).toBe(false);
  });
});
