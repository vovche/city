// What is painted in the arena: the canvas of the ring, its skirts and the boards over the frame.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { CANVAS_HALF_M, FLOOR_M, LEG_M, sideAt } from '../../fight/place';

const FONT = '"Arial Black", "DejaVu Sans", system-ui, sans-serif';
const CANVAS_PX = 1024;
const INK = { deep: '#0f2c66', mid: '#1b4aa0', gold: '#f2b632', pale: '#f3f1ea', red: '#b9252d', blue: '#2460c4' }; // prettier-ignore
const BOARD = { longM: 6.4, highM: 1.1, overM: 0.35 };
const SKIRT_M = 0.5;
const WORDS_TURN = Math.PI / 2;
/** Own light: the canvas lies under the lamps, the boards shine. */
const CANVAS_GLOW = 0.34;

type Ctx = CanvasRenderingContext2D;

/** A row of the cross-stitch of the town's towels: rhombs with hooks. */
function stitch(c: Ctx, x: number, y: number, long: number, cell: number): void {
  for (let at = 0; at + cell * 8 <= long + 1; at += cell * 8)
    for (let i = -4; i <= 4; i++)
      for (let j = -3; j <= 3; j++) {
        const d = Math.abs(i) + Math.abs(j);
        if (d !== 3 && d !== 1 && !(i === 0 && j === 0) && !(Math.abs(i) === 4 && j === 0))
          continue;
        c.fillStyle = d === 3 ? INK.red : INK.pale;
        c.fillRect(x + at + (i + 4) * cell, y + j * cell, cell - 1, cell - 1);
      }
}

function paintCanvas(c: Ctx, size: number): void {
  c.fillStyle = INK.deep;
  c.fillRect(0, 0, size, size);
  const mid = size / 2;
  // Rays from the middle.
  for (let i = 0; i < 24; i++) {
    c.fillStyle = i % 2 ? INK.mid : INK.deep;
    c.beginPath();
    c.moveTo(mid, mid);
    c.arc(mid, mid, size * 0.39, (i * Math.PI) / 12, ((i + 1) * Math.PI) / 12);
    c.fill();
  }
  // The corners of the fighters.
  for (const [x, color] of [[0, INK.red], [size, INK.blue]] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x, x);
    c.lineTo(Math.abs(x - size * 0.2), x);
    c.lineTo(x, Math.abs(x - size * 0.2));
    c.fill();
  } // prettier-ignore
  c.strokeStyle = INK.gold;
  c.lineWidth = 9;
  c.beginPath();
  c.arc(mid, mid, size * 0.39, 0, 7);
  c.stroke();
  c.lineWidth = 5;
  c.beginPath();
  c.arc(mid, mid, size * 0.2, 0, 7);
  c.stroke();
  for (let turn = 0; turn < 4; turn++) {
    c.save();
    c.translate(mid, mid);
    c.rotate((turn * Math.PI) / 2);
    stitch(c, -size * 0.3, -size * 0.455, size * 0.6, 8);
    c.restore();
  }
  c.save();
  // The words face the eye of a bout.
  c.translate(mid, mid);
  c.rotate(WORDS_TURN);
  c.fillStyle = INK.pale;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `900 ${size * 0.088}px ${FONT}`;
  c.fillText('ОХТИРКА', 0, -size * 0.012, size * 0.36);
  c.fillStyle = INK.gold;
  c.font = `700 ${size * 0.04}px ${FONT}`;
  c.fillText('АРЕНА', 0, size * 0.065);
  c.restore();
  // Traces of many bouts.
  for (let i = 0; i < 260; i++) {
    const a = i * 2.399;
    const r = size * 0.36 * Math.sqrt(((i * 37) % 101) / 101);
    c.strokeStyle = i % 3 ? 'rgb(0 0 0 / 7%)' : 'rgb(255 255 255 / 5%)';
    c.lineWidth = 2 + (i % 5);
    c.beginPath();
    c.arc(mid + Math.cos(a) * r, mid + Math.sin(a) * r, 12 + (i % 23), a, a + 1.1);
    c.stroke();
  }
}

function paintWords(c: Ctx, width: number, height: number): void {
  const row = height / 2;
  const skirt = c.createLinearGradient(0, 0, width, 0);
  skirt.addColorStop(0, INK.red);
  skirt.addColorStop(0.5, INK.deep);
  skirt.addColorStop(1, INK.blue);
  c.fillStyle = skirt;
  c.fillRect(0, 0, width, row);
  c.fillStyle = '#0c1526';
  c.fillRect(0, row, width, row);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = INK.pale;
  c.font = `900 ${row * 0.56}px ${FONT}`;
  c.fillText('ОХТИРКА  •  ТУТ СВОЇ', width / 2, row * 0.54, width * 0.9);
  c.strokeStyle = INK.gold;
  c.lineWidth = row * 0.06;
  c.strokeRect(row * 0.08, row * 1.08, width - row * 0.16, row * 0.84);
  c.fillStyle = INK.gold;
  c.font = `900 ${row * 0.66}px ${FONT}`;
  c.fillText('АРЕНА ГЕРОЇВ', width / 2, row * 1.54, width * 0.86);
}

export function createArenaSigns(scene: Scene, root: TransformNode, topM: number) {
  const sheet = (name: string, width: number, height: number, paint: typeof paintWords) => {
    const texture = new DynamicTexture(`arena/${name}`, { width, height }, scene, true);
    paint(texture.getContext() as Ctx, width, height);
    texture.update();
    texture.anisotropicFilteringLevel = 8;
    const material = new StandardMaterial(`arena/${name}`, scene);
    material.specularColor = Color3.Black();
    return { texture, material };
  };
  const build = (name: string, positions: number[], uvs: number[], material: StandardMaterial) => {
    const mesh = new Mesh(`arena/${name}`, scene);
    const indices = Array.from({ length: positions.length / 12 }, (_, i) => [0, 2, 1, 0, 3, 2].map(k => k + i * 4)).flat(); // prettier-ignore
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    const data = new VertexData();
    Object.assign(data, { positions, indices, normals, uvs });
    data.applyToMesh(mesh);
    mesh.parent = root;
    mesh.material = material;
    mesh.isPickable = false;
  };

  const canvas = sheet('canvas', CANVAS_PX, CANVAS_PX, paintCanvas);
  canvas.material.diffuseTexture = canvas.texture;
  canvas.material.emissiveTexture = canvas.texture;
  canvas.material.emissiveColor = Color3.Black();
  canvas.texture.level = 1;
  canvas.material.diffuseColor = new Color3(1 - CANVAS_GLOW, 1 - CANVAS_GLOW, 1 - CANVAS_GLOW);
  const h = CANVAS_HALF_M;
  build(
    'canvas',
    [-h, FLOOR_M, h, h, FLOOR_M, h, h, FLOOR_M, -h, -h, FLOOR_M, -h],
    [0, 0, 1, 0, 1, 1, 0, 1],
    canvas.material,
  );

  const words = sheet('marker-boards', 1024, 320, paintWords);
  // Drawn as light in both renderers: the one of the pages goes by the name of the material.
  words.material.diffuseTexture = words.texture;
  words.material.emissiveColor = Color3.White();
  words.material.diffuseColor = Color3.Black();
  words.material.disableLighting = true;
  const positions: number[] = [];
  const uvs: number[] = [];
  /** Stands along a side and looks out of the ring; row 0 = skirt, 1 = board. */
  const quad = (side: number, away: number, half: number, y: number, high: number, row: number, flip = 1): void => {
    const a = sideAt(side, away, -half * flip);
    const b = sideAt(side, away, half * flip);
    positions.push(a.x, y, a.z, b.x, y, b.z, b.x, y + high, b.z, a.x, y + high, a.z);
    const v = 1 - row / 2;
    uvs.push(0, v - 0.5, 1, v - 0.5, 1, v, 0, v);
  }; // prettier-ignore
  for (let side = 0; side < 4; side++) {
    quad(side, CANVAS_HALF_M + 0.012, CANVAS_HALF_M - 0.05, 0.02, SKIRT_M, 0);
    quad(side, LEG_M + 0.2, BOARD.longM / 2, topM + BOARD.overM, BOARD.highM, 1);
    quad(side, LEG_M + 0.15, BOARD.longM / 2, topM + BOARD.overM, BOARD.highM, 1, -1);
  }
  build('boards', positions, uvs, words.material);

  return {
    dispose() {
      for (const { texture, material } of [canvas, words]) {
        texture.dispose();
        material.dispose();
      }
    },
  };
}
