// From app/ after map:pull: bun tools/bench-bridge-railings.ts
// Use a fresh process for each sample. Measure Babylon mesh setup through the first visibility pass.
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { createBridgeRailings } from '../src/render/bridge-railings';

const data: { spawn: { x: number; z: number }; railings: number[][] } = await Bun.file(
  'public/okhtyrka/drive.json',
).json();
const engine = new NullEngine();
const scene = new Scene(engine);
scene.useRightHandedSystem = true;
const camera = new FreeCamera('view', new Vector3(data.spawn.x, 25, data.spawn.z), scene);
scene.activeCamera = camera;
camera.getViewMatrix(true);
const before = scene.onBeforeActiveMeshesEvaluationObservable;
const start = performance.now();
const rails = createBridgeRailings(scene, data.railings);
before.notifyObservers(scene);
const setupMs = performance.now() - start;
const spawnCount = scene.meshes.length;
const passes = [];
let inRangeVertices = 0;
for (const run of data.railings) {
  const offset = 3 * Math.floor(run.length / 6);
  camera.position.set(run[offset]!, run[offset + 1]! + 2, run[offset + 2]!);
  camera.getViewMatrix(true);
  const time = performance.now();
  before.notifyObservers(scene);
  passes.push(performance.now() - time);
  for (const mesh of scene.meshes)
    if (mesh.getLOD(camera)) inRangeVertices += mesh.getTotalVertices();
}
console.log(
  JSON.stringify({
    setupMs,
    spawnCount,
    all: scene.meshes.length,
    inRangeVertices,
    vertices: scene.meshes.reduce((sum, m) => sum + m.getTotalVertices(), 0),
    worstPassMs: Math.max(...passes),
    totalMs: setupMs + passes.reduce((sum, n) => sum + n, 0),
  }),
);
rails.dispose();
scene.dispose();
engine.dispose();
