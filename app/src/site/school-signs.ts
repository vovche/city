// The English classroom of the Vysoke school: a sign beside its door and posters inside, painted on
// canvases. Positions are in the school's own metres (assets/school-vysoke/world.json, class-1-4).
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';

export const ENGLISH_ROOM = { x0: 6, x1: 18.15, z0: -30.84, z1: -23.34, floorY: 0 } as const;

interface Board {
  lines: readonly string[];
  width: number;
  height: number;
  /** Middle, and the turn about the vertical; 0 is read from -z. */
  at: readonly [number, number, number];
  turn: number;
  paper: string;
}

const PX_PER_M = 320;
const BOARDS: readonly Board[] = [
  // Beside the door, in the corridor.
  { lines: ['ТЕСТ З АНГЛІЙСЬКОЇ', 'добра оцінка —', 'заробіток'], width: 1, height: 0.6, at: [5.78, 1.95, -26.1], turn: -Math.PI / 2, paper: '#1d4f8f' },
  // On the back wall of the room.
  { lines: ['PRONOUNS', 'I – me – my', 'he – him – his', 'she – her – her', 'we – us – our', 'they – them – their'], width: 1.2, height: 1.4, at: [17.9, 1.75, -28.9], turn: -Math.PI / 2, paper: '#215c3a' },
  { lines: ['TO BE — now', 'I am', 'he / she / it is', 'we / you / they are'], width: 1.4, height: 1.1, at: [17.9, 1.75, -26.9], turn: -Math.PI / 2, paper: '#7a2f55' },
  { lines: ['TO BE — past', 'I / he / she / it was', 'we / you / they were'], width: 1.4, height: 0.9, at: [17.9, 1.75, -24.7], turn: -Math.PI / 2, paper: '#8a5314' },
]; // prettier-ignore

/** Hangs the sign and the posters under the school's model; they go with it. */
export function createSchoolSigns(scene: Scene, parent: TransformNode): void {
  for (const [n, board] of BOARDS.entries()) {
    const { width, height, lines } = board;
    const size = { width: width * PX_PER_M, height: height * PX_PER_M };
    const texture = new DynamicTexture(`school-sign-${n}`, size, scene, true);
    const g = texture.getContext() as CanvasRenderingContext2D;
    g.fillStyle = board.paper;
    g.fillRect(0, 0, size.width, size.height);
    g.strokeStyle = '#f4ecd0';
    g.lineWidth = 8;
    g.strokeRect(8, 8, size.width - 16, size.height - 16);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const step = (size.height - 32) / lines.length;
    lines.forEach((line, i) => {
      g.font = `700 ${Math.min(step * 0.6, i ? 34 : 44)}px system-ui, sans-serif`;
      g.fillText(line, size.width / 2, 16 + step * (i + 0.5), size.width - 36);
    });
    texture.update();
    const material = new StandardMaterial(`school-sign-${n}`, scene);
    material.diffuseTexture = texture;
    material.specularColor = Color3.Black();
    // Some light of its own: a room is dim for the lights of the town.
    material.emissiveColor = new Color3(0.3, 0.3, 0.3);
    material.backFaceCulling = false;
    const mesh = CreatePlane(`school-sign-${n}`, { width, height }, scene);
    mesh.material = material;
    mesh.parent = parent;
    mesh.position.set(...board.at);
    mesh.rotation.y = board.turn;
    mesh.isPickable = false;
    mesh.onDisposeObservable.addOnce(() => {
      material.dispose();
      texture.dispose();
    });
  }
}
