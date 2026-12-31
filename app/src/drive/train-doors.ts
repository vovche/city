// The doors of the carriages: drawn shut as a part of the carriage; at the station a dark doorway
// and a sliding leaf lie over one of them, so that people come out of an opening, not of a wall.
import { Color4 } from '@babylonjs/core/Maths/math.color';
import type { Material } from '@babylonjs/core/Materials/material';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Scene } from '@babylonjs/core/scene';

/** Doors from the middle of a carriage, m. */
export const DOOR_Z_M = 9.6;
const FLOOR_M = 0.65;
const DOOR = { width: 1.1, height: 2.05, thick: 0.04 };
/** The outside of a shut door from the middle line of the carriage, m. */
const FACE_M = 1.6;
const COLORS = {
  leaf: new Color4(0.3, 0.52, 0.4, 1),
  glass: new Color4(0.08, 0.1, 0.13, 1),
  step: new Color4(0.2, 0.2, 0.2, 1),
  inside: new Color4(0.03, 0.03, 0.035, 1),
};
const GLASS = { width: 0.6, height: 0.7, y: 1.5 };
const STEP = { width: 3.7, height: 0.08, depth: 1, y: 0.4 };

type AddBox = (w: number, h: number, d: number, y: number, z: number, color: Color4) => void;

/** The shut doors on both sides of a carriage at `z`, with a step under them. */
export function doorParts(add: AddBox, z: number): void {
  const { width, height } = DOOR;
  add(2 * FACE_M, height, width, FLOOR_M + height / 2, z, COLORS.leaf);
  add(2 * FACE_M + 0.01, GLASS.height, GLASS.width, FLOOR_M + GLASS.y, z, COLORS.glass);
  add(STEP.width, STEP.height, STEP.depth, STEP.y, z, COLORS.step);
}

interface WayOut {
  outX: number;
  outZ: number;
}
export interface TrainDoor {
  /** 0 = shut, 1 = open, on the side that looks along `out`. */
  slide(open: number, out: WayOut): void;
  /** In the doorway, at the height of the floor. */
  place(out: WayOut): { x: number; y: number; z: number; outX: number; outZ: number };
}

export function createTrainDoors(scene: Scene, material: Material) {
  const box = (name: string, h: number, w: number, d: number, color: Color4): Mesh =>
    MeshBuilder.CreateBox(
      name,
      { width: d, height: h, depth: w, faceColors: Array.from({ length: 6 }, () => color) },
      scene,
    );
  const { width, height, thick } = DOOR;
  const glass = box('dynamic/doors/glass', GLASS.height, GLASS.width, thick + 0.01, COLORS.glass);
  glass.position.y = GLASS.y - height / 2;
  const templates = {
    way: box('dynamic/doors/way', height, width, thick, COLORS.inside),
    leaf: Mesh.MergeMeshes(
      [box('dynamic/doors/leaf', height, width, thick, COLORS.leaf), glass],
      true,
    )!,
  };
  templates.leaf.name = 'dynamic/doors/leaf';
  for (const mesh of Object.values(templates)) {
    mesh.material = material;
    mesh.isPickable = false;
    mesh.setEnabled(false);
  }
  return {
    /** The door at the front (1) or the back (-1) end of a carriage. */
    add(car: AbstractMesh, end: 1 | -1): TrainDoor {
      const place = (name: 'way' | 'leaf') => {
        const mesh = templates[name].createInstance(`dynamic/doors/${name}/${car.name}`);
        mesh.parent = car;
        mesh.isPickable = false;
        mesh.position.set(0, FLOOR_M + height / 2, end * DOOR_Z_M);
        mesh.setEnabled(false);
        return mesh;
      };
      const way = place('way');
      const leaf = place('leaf');
      /** The side of the carriage that looks out: its own +x or -x. */
      const sideOf = ({ outX, outZ }: WayOut): 1 | -1 => {
        const yaw = car.rotation.y;
        return outX * Math.cos(yaw) - outZ * Math.sin(yaw) >= 0 ? 1 : -1;
      };
      return {
        slide(open, out) {
          way.setEnabled(open > 0);
          leaf.setEnabled(open > 0);
          if (open <= 0) return;
          const side = sideOf(out);
          way.position.x = side * FACE_M;
          leaf.position.x = side * (FACE_M + thick);
          leaf.position.z = end * (DOOR_Z_M - open * width);
        },
        place(out) {
          const yaw = car.rotation.y;
          const side = sideOf(out);
          const outX = side * Math.cos(yaw);
          const outZ = -side * Math.sin(yaw);
          const along = end * DOOR_Z_M;
          return {
            x: car.position.x + Math.sin(yaw) * along + outX * FACE_M,
            y: car.position.y + FLOOR_M,
            z: car.position.z + Math.cos(yaw) * along + outZ * FACE_M,
            outX,
            outZ,
          };
        },
      };
    },
    dispose(): void {
      for (const mesh of Object.values(templates)) mesh.dispose();
    },
  };
}
