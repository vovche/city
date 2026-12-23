// Third and orbit views keep the walker visible when tall traffic is behind them: real camera,
// real traffic, checked against box meshes built from the traffic's own poses.
import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Ray } from '@babylonjs/core/Culling/ray';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Viewport } from '@babylonjs/core/Maths/math.viewport';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import { type PlayerState } from '../../src/game/state';
import { createPlayerCamera, type PlayerCameraMode } from '../../src/camera/player-camera';
import type { CarModelSpec } from '../../src/traffic/car-catalog';
import type { CarLibrary } from '../../src/traffic/car-library';
import { createTraffic, type TrafficCarInfo } from '../../src/traffic/traffic';

const FRAME_S = 1 / 60;
/** Babylon's setTarget shifts an axis-aligned camera by its 1 mm epsilon. */
const NUDGE_M = 2e-3;
/** Distance between the walker and the bus nose in the reported screenshot. */
const GAP_M = 0.38;
const BUS = { length: 10, width: 2.5, height: 3.1 };
const SEDAN = { length: 4.1, width: 1.6, height: 1.4 };
const terrain = {
  x0: -5000,
  z0: -5000,
  cell: 10000,
  n: 1,
  heights: [
    [0, 0],
    [0, 0],
  ],
};
const roads = [
  [
    'primary',
    [
      [0, 0],
      [600, 0],
    ],
  ],
];

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

function library(scene: Scene, size: typeof BUS): CarLibrary {
  const spec: CarModelSpec = {
    id: 'box',
    name: 'box',
    file: 'box.glb',
    kind: 'sedan',
    role: 'bus',
    ...size,
    triangles: 1,
    bytes: 1,
    sha256: 'c'.repeat(64),
    credits: 'test',
  };
  return {
    specs: [spec],
    spec: () => spec,
    createMesh(_id, name) {
      const mesh = new Mesh(name, scene);
      const data = new VertexData();
      data.positions = [0, 0, 0, 1, 0, 0, 0, 1, 0];
      data.indices = [0, 1, 2];
      data.applyToMesh(mesh);
      return mesh;
    },
    dispose() {},
  };
}

async function rig(mode: PlayerCameraMode, size = BUS) {
  let nowMs = 1000;
  const clock = spyOn(performance, 'now').mockImplementation(() => nowMs);
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const traffic = createTraffic(scene, { terrain, roads }, { library: library(scene, size) })!;
  for (let i = 0; i < 3; i++) await Promise.resolve();
  const cam = createPlayerCamera(scene);
  cam.setMode(mode);
  cam.setNearbyCars((x, z, radius, visit) => traffic.forEachNearbyCar(x, z, radius, visit));
  cleanups.push(() => {
    cam.dispose();
    traffic.dispose();
    scene.dispose();
    engine.dispose();
    clock.mockRestore();
  });
  const first = traffic.snapshot()[0]!;
  traffic.update(0, { x: first.x, y: 0, z: first.z } as never);
  /** Point `ahead` metres in front of the car centre and `side` metres to its right. */
  const at = (car: TrafficCarInfo, ahead: number, side = 0): PlayerState => ({
    x: car.x - Math.sin(car.yaw) * ahead + Math.cos(car.yaw) * side,
    y: car.y,
    z: car.z - Math.cos(car.yaw) * ahead - Math.sin(car.yaw) * side,
    yaw: car.yaw,
    pitch: 0,
    vy: 0,
    grounded: true,
    buttons: 0,
    lastSeq: 0,
  });
  const frame = (player: PlayerState, pitch = 0) => {
    nowMs += FRAME_S * 1000;
    cam.update(player, player, 1, pitch, player.yaw);
  };
  const run = (player: PlayerState, seconds = 1) => {
    for (let i = 0; i < Math.round(seconds / FRAME_S); i++) frame(player);
  };
  const drive = () => {
    const car = traffic.snapshot()[0]!;
    traffic.update(FRAME_S, { x: car.x, y: 0, z: car.z } as never);
  };
  /** The camera sees the walker's chest and head past every car, and is outside all of them. */
  const visible = (player: PlayerState): boolean =>
    traffic.snapshot().every(car => {
      const box = new Mesh('oracle', scene);
      const hx = size.width / 2;
      const hz = size.length / 2;
      const inverse = Matrix.RotationY(car.yaw)
        .multiply(Matrix.Translation(car.x, car.y, car.z))
        .invert();
      const eye = Vector3.TransformCoordinates(cam.camera.position, inverse);
      const clear = [1, 1.5].every(height => {
        const point = Vector3.TransformCoordinates(
          new Vector3(player.x, player.y + height, player.z),
          inverse,
        );
        const offset = eye.subtract(point);
        const ray = new Ray(point, offset.normalizeToNew(), offset.length());
        return !ray.intersectsBoxMinMax(new Vector3(-hx, 0, -hz), new Vector3(hx, size.height, hz));
      });
      box.dispose();
      return clear;
    });
  /** Screen position of the walker's chest, 0..1 from the top left corner. */
  const onScreen = (player: PlayerState) => {
    cam.camera.getViewMatrix(true);
    const projected = Vector3.Project(
      new Vector3(player.x, player.y + 1, player.z),
      Matrix.Identity(),
      cam.camera.getViewMatrix().multiply(cam.camera.getProjectionMatrix(true)),
      new Viewport(0, 0, 1, 1),
    );
    return { x: projected.x, y: projected.y };
  };
  return { cam, traffic, scene, at, frame, run, drive, visible, onScreen };
}

/** Where the view goes without any traffic source. */
const plain = (player: PlayerState) => {
  const back = 3;
  return new Vector3(
    player.x + Math.sin(player.yaw) * back,
    player.y + 2.5,
    player.z + Math.cos(player.yaw) * back,
  );
};

const noseAhead = BUS.length / 2 + GAP_M;

describe('camera and traffic', () => {
  test.each(['third', 'orbit'] as const)(
    '%s view sees the walker over a bus stopped behind, and does not touch the aim',
    async mode => {
      const r = await rig(mode);
      const player = r.at(r.traffic.snapshot()[0]!, noseAhead);
      r.frame(player);
      // The very first frame must already be clear.
      expect(r.visible(player)).toBe(true);
      r.run(player);
      expect(r.visible(player)).toBe(true);
      const screen = r.onScreen(player);
      expect(screen.x).toBeCloseTo(0.5, 1);
      expect(screen.y).toBeCloseTo(0.5, 1);
      expect(r.cam.get().yaw).toBeCloseTo(player.yaw, 3);
    },
  );

  test('stays clear and moves without jumps while a bus drives up and past', async () => {
    const r = await rig('third');
    const player = r.at(r.traffic.snapshot()[0]!, noseAhead + 9);
    r.run(player, 0.1);
    let last = r.cam.camera.position.clone();
    let highest = 0;
    let worstStep = 0;
    /** Free road between the walker and the bus nose. */
    const gap = () => {
      const car = r.traffic.snapshot()[0]!;
      return Math.hypot(player.x - car.x, player.z - car.z) - BUS.length / 2;
    };
    // Up to where a real bus stops; it never enters the walker.
    while (gap() > GAP_M) {
      r.drive();
      r.frame(player);
      expect(r.visible(player)).toBe(true);
      worstStep = Math.max(worstStep, Vector3.Distance(last, r.cam.camera.position));
      last = r.cam.camera.position.clone();
      highest = Math.max(highest, last.y - player.y);
    }
    expect(highest).toBeGreaterThan(BUS.height);
    expect(worstStep).toBeLessThan(0.8);
  });

  test('returns to the normal view once the walker has left the bus', async () => {
    const r = await rig('third');
    const car = r.traffic.snapshot()[0]!;
    r.run(r.at(car, noseAhead));
    const away = r.at(car, noseAhead, 8);
    r.run(away);
    expect(Vector3.Distance(r.cam.camera.position, plain(away))).toBeLessThan(NUDGE_M);
  });

  test('a bus beside the sight line, or a low car behind, changes nothing', async () => {
    const side = await rig('third');
    const beside = side.at(side.traffic.snapshot()[0]!, 0, 3);
    side.run(beside);
    expect(Vector3.Distance(side.cam.camera.position, plain(beside))).toBeLessThan(NUDGE_M);
    const low = await rig('third', SEDAN);
    const player = low.at(low.traffic.snapshot()[0]!, SEDAN.length / 2 + GAP_M);
    low.run(player);
    expect(Vector3.Distance(low.cam.camera.position, plain(player))).toBeLessThan(NUDGE_M);
  });

  test('a taken car no longer moves the view', async () => {
    const r = await rig('third');
    const car = r.traffic.snapshot()[0]!;
    const player = r.at(car, noseAhead);
    r.traffic.take(car.index);
    r.run(player);
    expect(Vector3.Distance(r.cam.camera.position, plain(player))).toBeLessThan(NUDGE_M);
  });

  test('first person ignores traffic', async () => {
    const r = await rig('first');
    const player = r.at(r.traffic.snapshot()[0]!, noseAhead);
    r.run(player);
    expect(r.cam.camera.position.y).toBeCloseTo(player.y + 1.5, 5);
    expect(r.cam.camera.position.x).toBeCloseTo(player.x, 5);
  });

  test('the walker knocked down in front of a bus and getting up stays in sight', async () => {
    const r = await rig('third');
    const player = r.at(r.traffic.snapshot()[0]!, noseAhead);
    r.cam.knockDown('car', { x: -Math.sin(player.yaw), z: -Math.cos(player.yaw) });
    for (let i = 0; i < 400; i++) {
      r.frame(player);
      expect(r.visible(player)).toBe(true);
    }
  });
});
