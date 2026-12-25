// The three doors on the street, where one walks in: arched wooden leaves in a white surround.
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { seeded } from './atlas';
import { doorWood } from './paint-decor';
import { DOORS, toWorld, yawOf } from './plan';

const WIDTH = 2.9;
const HEIGHT = 4.1;
const PX = { width: 384, height: 544 };

/** The door with its surround on a see-through ground. */
function paint(ctx: CanvasRenderingContext2D): void {
  const { width: w, height: h } = PX;
  const arch = (inset: number): void => {
    const r = w / 2 - inset;
    ctx.beginPath();
    ctx.moveTo(inset, h);
    ctx.lineTo(inset, w / 2);
    ctx.arc(w / 2, w / 2, r, Math.PI, 0);
    ctx.lineTo(w - inset, h);
    ctx.closePath();
  };
  ctx.clearRect(0, 0, w, h);
  for (const [inset, color] of [
    [0, '#ece9dc'],
    [16, '#7fbfae'],
    [26, '#f4f1e6'],
    [38, '#2c1808'],
  ] as const) {
    ctx.fillStyle = color;
    arch(inset);
    ctx.fill();
  }
  ctx.save();
  arch(44);
  ctx.clip();
  ctx.translate(44, 44);
  doorWood(ctx, w - 88, h - 44);
  ctx.restore();
  // Iron lattice in the arched head.
  ctx.strokeStyle = '#171310';
  ctx.lineWidth = 5;
  const random = seeded(2);
  for (let i = 1; i < 8; i++) {
    const a = Math.PI + (Math.PI * i) / 8;
    ctx.beginPath();
    ctx.moveTo(w / 2, w / 2);
    ctx.lineTo(w / 2 + Math.cos(a) * (w / 2 - 44), w / 2 + Math.sin(a) * (w / 2 - 44) + random());
    ctx.stroke();
  }
}

export function createStreetDoors(scene: Scene, floorY: number): { dispose(): void } {
  const texture = new DynamicTexture('cathedral-door', PX, scene, true);
  paint(texture.getContext() as CanvasRenderingContext2D);
  texture.update(true);
  texture.hasAlpha = true;
  const material = new StandardMaterial('cathedral-door', scene);
  material.diffuseTexture = texture;
  material.specularColor = Color3.Black();
  // A little of its own light: the door must not be a black hole in shade.
  material.emissiveColor = new Color3(0.12, 0.12, 0.12);
  material.useAlphaFromDiffuseTexture = false;
  material.backFaceCulling = false;
  const meshes = DOORS.map(door => {
    const mesh = new Mesh(`cathedral-door-${door.id}`, scene);
    const data = new VertexData();
    const half = WIDTH / 2;
    data.positions = [-half, 0, 0, half, 0, 0, half, HEIGHT, 0, -half, HEIGHT, 0];
    data.normals = [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1];
    data.uvs = [0, 0, 1, 0, 1, 1, 0, 1];
    data.indices = [0, 1, 2, 0, 2, 3];
    data.applyToMesh(mesh);
    mesh.material = material;
    const at = toWorld(door.face.u, door.face.v);
    mesh.position.set(at.x, floorY, at.z);
    // The card looks along its -z: that is what a yaw looks to.
    mesh.rotation.y = yawOf(door.out.u, door.out.v);
    mesh.isPickable = false;
    return mesh;
  });
  return {
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
