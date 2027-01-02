// The ice: lines, circles and creases under it, the scratches of the blades over them, painted once.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { RINK } from '../../game/hockey';
import { ICE_Y, rinkEdge } from './rink-shape';

const WIDTH_PX = 2048;
const HEIGHT_PX = 870;
const ICE = '#c3d6e2';
const RED = '#c8283a';
const BLUE = '#1f54b4';
const SCRATCHES = 900;
const MARGIN = 0.1;

/** Draws in metres from the middle of the rink. */
function paint(c: CanvasRenderingContext2D): void {
  const { halfX, halfZ, goalX, blueX } = RINK;
  c.fillStyle = ICE;
  c.fillRect(0, 0, WIDTH_PX, HEIGHT_PX);
  c.setTransform(
    WIDTH_PX / (2 * (halfX + MARGIN)), 0, 0, HEIGHT_PX / (2 * (halfZ + MARGIN)),
    WIDTH_PX / 2, HEIGHT_PX / 2,
  ); // prettier-ignore
  const stripe = (x: number, w: number, color: string): void => {
    c.fillStyle = color;
    c.fillRect(x - w / 2, -halfZ - 1, w, 2 * halfZ + 2);
  };
  const ring = (x: number, z: number, r: number, color: string): void => {
    c.beginPath();
    c.arc(x, z, r, 0, 2 * Math.PI);
    c.strokeStyle = color;
    c.stroke();
  };
  const dot = (x: number, z: number, r: number, color: string): void => {
    c.beginPath();
    c.arc(x, z, r, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
  };
  // A snowflake in the middle circle.
  c.save();
  c.globalAlpha = 0.5;
  c.strokeStyle = '#5c93d6';
  c.lineWidth = 0.17;
  for (let k = 0; k < 6; k++) {
    c.save();
    c.rotate((k * Math.PI) / 3 + Math.PI / 6);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, 3.5);
    for (const [at, long] of [
      [1.5, 0.75],
      [2.4, 0.95],
    ] as const) {
      c.moveTo(-long, at + long * 0.7);
      c.lineTo(0, at);
      c.lineTo(long, at + long * 0.7);
    }
    c.stroke();
    c.restore();
  }
  c.restore();
  c.lineWidth = 0.08;
  for (const side of [-1, 1]) {
    stripe(side * goalX, 0.08, RED);
    stripe(side * blueX, 0.3, BLUE);
    // The crease.
    c.beginPath();
    c.arc(side * goalX, 0, 1.83, Math.PI / 2, (3 * Math.PI) / 2, side < 0);
    c.closePath();
    c.fillStyle = '#9fcdf0';
    c.fill();
    c.strokeStyle = RED;
    c.stroke();
    for (const across of [-1, 1]) {
      const [x, z] = [side * 21.03, across * 6.71];
      ring(x, z, 4.57, RED);
      dot(x, z, 0.32, RED);
      dot(side * 6.1, z, 0.32, RED);
      c.fillStyle = RED;
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          c.fillRect(x + a * 0.95 - 0.04, z + b * 4.9 - 0.3, 0.08, 0.6);
          c.fillRect(x + a * 1.0 - 0.6 * (a < 0 ? 1 : 0), z + b * 0.3 - 0.04, 0.6, 0.08);
        }
    }
  }
  stripe(0, 0.3, RED);
  c.fillStyle = ICE;
  for (let z = -halfZ; z < halfZ; z += 1.1) c.fillRect(-0.06, z, 0.12, 0.35);
  ring(0, 0, 4.57, BLUE);
  dot(0, 0, 0.16, BLUE);
  c.beginPath();
  c.arc(0, -halfZ, 3.05, 0, Math.PI);
  c.strokeStyle = RED;
  c.stroke();
  // The name of the town under the ice, read from the main stand.
  c.fillStyle = 'rgba(31, 84, 180, 0.55)';
  c.font = 'bold 2px sans-serif';
  c.textAlign = 'center';
  for (const x of [-14.3, 14.3]) c.fillText('ОХТИРКА', x, 0.7, 9.5);

  // Blades leave long shallow arcs, more of them by the goals.
  let seed = 7;
  const roll = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < SCRATCHES; i++) {
    const x = (roll() - 0.5) * 2 * halfX;
    const z = (roll() - 0.5) * 2 * halfZ;
    const r = 1.5 + roll() * 12;
    const from = roll() * 2 * Math.PI;
    c.beginPath();
    c.arc(x + r * Math.cos(from), z + r * Math.sin(from), r, from + Math.PI - 0.9 / r, from + Math.PI + (0.5 + roll() * 2.4) / r); // prettier-ignore
    c.strokeStyle = i % 3 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(120, 150, 175, 0.28)';
    c.lineWidth = 0.02 + roll() * 0.03;
    c.stroke();
  }
  // Snow is swept to the boards.
  const edge = rinkEdge(0);
  c.beginPath();
  edge.forEach(({ x, z }, i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
  c.closePath();
  for (const [width, alpha] of [
    [1.6, 0.16],
    [0.9, 0.25],
    [0.35, 0.5],
  ] as const) {
    c.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    c.lineWidth = width;
    c.stroke();
  }
}

export function createIceSheet(scene: Scene, parent: Mesh) {
  const { halfX, halfZ } = RINK;
  const texture = new DynamicTexture(
    'rink/ice',
    { width: WIDTH_PX, height: HEIGHT_PX },
    scene,
    true,
  );
  paint(texture.getContext() as CanvasRenderingContext2D);
  texture.update();
  texture.anisotropicFilteringLevel = 8;
  const edge = rinkEdge(0.02);
  const mesh = new Mesh('rink/ice', scene);
  const data = new VertexData();
  data.positions = [0, ICE_Y, 0, ...edge.flatMap(({ x, z }) => [x, ICE_Y, z])];
  data.normals = [0, 0, ...edge].flatMap(() => [0, 1, 0]).slice(0, data.positions.length);
  data.uvs = [{ x: 0, z: 0 }, ...edge].flatMap(({ x, z }) => [
    x / (2 * (halfX + MARGIN)) + 0.5,
    0.5 - z / (2 * (halfZ + MARGIN)),
  ]);
  data.indices = edge.flatMap((_, i) => [0, i + 1, ((i + 1) % edge.length) + 1]);
  data.applyToMesh(mesh);
  mesh.parent = parent;
  mesh.isPickable = false;
  const material = new StandardMaterial('rink/ice', scene);
  material.diffuseTexture = texture;
  material.specularColor = new Color3(0.32, 0.34, 0.36);
  material.specularPower = 90;
  material.backFaceCulling = false;
  mesh.material = material;
  return { mesh, material };
}
