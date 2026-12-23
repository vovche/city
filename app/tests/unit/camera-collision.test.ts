import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { createPlayerCamera } from '../../src/camera/player-camera';

// A close hit can collapse the orbit distance to zero; actual camera orientation
// must still match the requested look and the debug pose through this transition.
test('collapsed orbit retains the requested actual view direction', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const camera = createPlayerCamera(scene);
  const player = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    tool: 0,
    using: false,
    lightOn: false,
    vy: 0,
    kx: 0,
    kz: 0,
    grounded: true,
    buttons: 0,
    lastSeq: 0,
  };
  try {
    camera.setMode('orbit');
    camera.update(player, player, 1, 0, -0.6);
    const wall = CreateBox('near-wall', { width: 4, height: 4, depth: 0.02 }, scene);
    wall.material = new StandardMaterial('wall-material', scene);
    wall.position.set(0, 1.5, 0.03);
    wall.computeWorldMatrix(true);
    for (const yaw of [0.8, -0.4]) {
      camera.update(player, player, 1, -0.2, yaw);
      const direction = camera.camera.getForwardRay().direction;
      expect(direction.x).toBeCloseTo(-Math.sin(yaw) * Math.cos(-0.2), 4);
      expect(direction.y).toBeCloseTo(Math.sin(-0.2), 4);
      expect(direction.z).toBeCloseTo(-Math.cos(yaw) * Math.cos(-0.2), 4);
      expect(camera.get().yaw).toBeCloseTo(yaw, 4);
      expect(camera.get().pitch).toBeCloseTo(-0.2, 4);
    }
  } finally {
    camera.dispose();
    scene.dispose();
    engine.dispose();
  }
});
