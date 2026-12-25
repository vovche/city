// What is in the hands while eating: the bite, the bowl with a spoon or fork, the bottle or cup.
// They follow the fists of the posed body; which way they point follows how high the hand is.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { Food } from '../game/economy';
import type { PlayerFigure } from './avatars/player-figure';

/** The part of the name that the indoor view lets through (site/indoor/view.ts). */
const NAME = 'ped-crowd-player-food';
/** Heights in hip heights of the body: the mouth, and where a hand starts to tip a thing to it. */
const MOUTH = 1.52;
const TIP_FROM = 1.15;
const TIP_FULL = 1.38;
const MOUTH_AHEAD_M = 0.09;
const STEEL: Rgb = [0.75, 0.77, 0.8];
const BREAD: Rgb = [0.72, 0.45, 0.18];

type Rgb = readonly [number, number, number];

export interface FoodProps {
  /** Once a frame while a food is eaten; `feet` and `yaw` are those of the body. */
  show(
    food: Food,
    body: Pick<PlayerFigure, 'handAt' | 'hipM'>,
    feet: { x: number; y: number; z: number },
    yaw: number,
  ): void;
  hide(): void;
  dispose(): void;
}

export function createFoodProps(scene: Scene): FoodProps {
  const materials = new Map<string, StandardMaterial>();
  const paint = (colour: Rgb): StandardMaterial => {
    const key = colour.join();
    let material = materials.get(key);
    if (!material) {
      material = new StandardMaterial(`${NAME}-${key}`, scene);
      material.diffuseColor = new Color3(...colour);
      material.emissiveColor = new Color3(...colour).scale(0.3);
      material.specularColor = Color3.Black();
      materials.set(key, material);
    }
    return material;
  };
  const part = (mesh: Mesh, parent: TransformNode, colour: Rgb, x = 0, y = 0, z = 0): void => {
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    mesh.material = paint(colour);
    mesh.isPickable = false;
  };
  const box = (width: number, height: number, depth: number): Mesh =>
    CreateBox(NAME, { width, height, depth }, scene);
  const tube = (height: number, top: number, bottom: number): Mesh =>
    CreateCylinder(
      NAME,
      { height, diameterTop: top, diameterBottom: bottom, tessellation: 14 },
      scene,
    );
  const ball = (x: number, y: number, z: number): Mesh =>
    CreateSphere(NAME, { diameterX: x, diameterY: y, diameterZ: z, segments: 10 }, scene);

  /** Right hand, pointing along its `y`; left hand, upright. */
  let right: TransformNode | null = null;
  let left: TransformNode | null = null;
  let made = '';

  const make = (food: Food): void => {
    right?.dispose();
    left?.dispose();
    right = new TransformNode(NAME, scene);
    left = null;
    made = food.id;
    const colour = food.colour;
    if (food.id === 'apple') {
      part(ball(0.085, 0.08, 0.085), right, colour, 0, 0.02);
      part(box(0.008, 0.025, 0.008), right, BREAD, 0, 0.07);
    } else if (food.id === 'bun') {
      part(ball(0.12, 0.07, 0.1), right, colour, 0, 0.02);
      part(ball(0.07, 0.02, 0.06), right, [0.2, 0.12, 0.1], 0, 0.052);
    } else if (food.id === 'sandwich') {
      part(box(0.11, 0.022, 0.1), right, BREAD, 0, 0.005);
      part(box(0.115, 0.012, 0.105), right, colour, 0, 0.022);
      part(box(0.11, 0.022, 0.1), right, BREAD, 0, 0.039);
    } else if (food.eating === 'eat_bowl') {
      part(box(0.012, 0.15, 0.006), right, STEEL, 0, 0.05);
      if (food.id === 'varenyky') {
        for (const x of [-0.012, 0, 0.012]) part(box(0.004, 0.045, 0.004), right, STEEL, x, 0.145);
        part(box(0.03, 0.006, 0.006), right, STEEL, 0, 0.125);
        part(ball(0.04, 0.025, 0.02), right, colour, 0, 0.165);
      } else {
        part(ball(0.036, 0.055, 0.016), right, STEEL, 0, 0.14);
        part(ball(0.026, 0.04, 0.014), right, colour, 0, 0.142);
      }
      left = new TransformNode(NAME, scene);
      part(tube(0.065, 0.16, 0.085), left, [0.92, 0.9, 0.85]);
      part(tube(0.004, 0.142, 0.142), left, colour, 0, 0.034);
      if (food.id === 'varenyky')
        for (const [x, z] of [
          [-0.03, 0.01],
          [0.025, -0.025],
          [0.02, 0.03],
        ] as const)
          // prettier-ignore
          part(ball(0.05, 0.028, 0.035), left, colour, x, 0.043, z);
    } else if (food.id === 'water') {
      part(tube(0.17, 0.062, 0.062), right, colour, 0, 0.03);
      part(tube(0.04, 0.028, 0.062), right, colour, 0, 0.135);
      part(tube(0.022, 0.03, 0.03), right, [0.1, 0.3, 0.75], 0, 0.166);
    } else {
      part(tube(0.11, 0.075, 0.055), right, [0.93, 0.93, 0.95], 0, 0.035);
      part(tube(0.004, 0.066, 0.066), right, colour, 0, 0.092);
    }
  };

  const hands = [new Vector3(), new Vector3()] as const;
  const way = new Vector3();
  const low = new Vector3();
  const up = Vector3.Up();

  return {
    show(food, body, feet, yaw) {
      if (made !== food.id) make(food);
      const fist = body.handAt(0, hands[0]);
      const other = body.handAt(1, hands[1]);
      const hipM = body.hipM();
      const seen = fist !== null && other !== null && hipM !== null;
      right!.setEnabled(seen);
      left?.setEnabled(seen);
      if (!seen) return;
      right!.position.copyFrom(fist);
      if (left) {
        left.position.copyFrom(other);
        left.position.y += 0.035;
      }
      const share = Math.min(1, Math.max(0, ((fist.y - feet.y) / hipM - TIP_FROM) / (TIP_FULL - TIP_FROM))); // prettier-ignore
      way.set(
        feet.x - Math.sin(yaw) * MOUTH_AHEAD_M,
        feet.y + hipM * MOUTH,
        feet.z - Math.cos(yaw) * MOUTH_AHEAD_M,
      );
      way.subtractInPlace(fist).normalize();
      // A spoon goes down into the bowl, everything else stands upright, until it nears the mouth.
      if (left) low.copyFrom(left.position).subtractInPlace(fist).normalize();
      else low.copyFrom(up);
      Vector3.LerpToRef(low, way, share, way);
      right!.rotationQuaternion ??= new Quaternion();
      Quaternion.FromUnitVectorsToRef(up, way.normalize(), right!.rotationQuaternion);
    },
    hide() {
      right?.setEnabled(false);
      left?.setEnabled(false);
    },
    dispose() {
      right?.dispose();
      left?.dispose();
      materials.forEach(m => m.dispose());
    },
  };
}
