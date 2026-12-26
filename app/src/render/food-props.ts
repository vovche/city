// What is in the hands while eating: the bite, the bowl with a spoon or fork, the bottle or cup.
// Each grip is fixed in the rest frame of its wrist, including during blends.
import { bowlGrip, gripOf } from './avatars/meal-grip';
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
const STEEL: Rgb = [0.88, 0.91, 0.96];
const BREAD: Rgb = [0.72, 0.45, 0.18];

type Rgb = readonly [number, number, number];

export interface FoodProps {
  /** Only the spoonful appears and disappears. The utensil always follows the wrist. */
  show(
    food: Food,
    body: Pick<PlayerFigure, 'handAt' | 'hipM'>,
    timeS: number,
    seated?: boolean,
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
      material.emissiveColor = new Color3(...colour).scale(colour === STEEL ? 0.54 : 0.3);
      material.specularColor = colour === STEEL ? Color3.White() : Color3.Black();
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
  let held: ReturnType<typeof gripOf>;
  let spoonful: Mesh | null = null;
  let made = '';

  const make = (food: Food): void => {
    right?.dispose();
    left?.dispose();
    right = new TransformNode(NAME, scene);
    left = null;
    spoonful = null;
    made = food.id;
    held = gripOf(food);
    const colour = food.colour;
    if (food.id === 'apple') {
      part(ball(0.085, 0.08, 0.085), right, colour, 0, 0.02);
      part(box(0.008, 0.025, 0.008), right, BREAD, 0, 0.07);
    } else if (food.id === 'bun' || food.id === 'bread') {
      part(ball(0.12, 0.07, 0.1), right, colour, 0, 0.02);
      if (food.id === 'bun') part(ball(0.07, 0.02, 0.06), right, [0.2, 0.12, 0.1], 0, 0.052);
    } else if (food.id === 'sandwich') {
      part(box(0.11, 0.022, 0.1), right, BREAD, 0, 0.005);
      part(box(0.115, 0.012, 0.105), right, colour, 0, 0.022);
      part(box(0.11, 0.022, 0.1), right, BREAD, 0, 0.039);
    } else if (food.eating === 'eat_bowl') {
      // Leave a visible shaft between the curled fingers and the scoop.
      part(box(0.014, 0.176, 0.009), right, STEEL, 0, 0.058);
      if (food.id === 'varenyky') {
        for (const x of [-0.012, 0, 0.012]) part(box(0.004, 0.045, 0.004), right, STEEL, x, 0.145);
        part(box(0.03, 0.006, 0.006), right, STEEL, 0, 0.125);
        spoonful = ball(0.04, 0.025, 0.02);
        part(spoonful, right, colour, 0, 0.165);
      } else {
        part(ball(0.044, 0.058, 0.015), right, STEEL, 0, 0.158);
        spoonful = ball(0.035, 0.044, 0.012);
        part(spoonful, right, colour, 0, 0.158, -0.007);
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
      part(tube(0.022, 0.03, 0.03), right, colour, 0, 0.166);
      part(tube(0.006, 0.033, 0.033), right, [0.1, 0.3, 0.75], 0, 0.158);
      part(tube(0.044, 0.063, 0.063), right, [0.12, 0.44, 0.78], 0, 0.044);
    } else {
      part(tube(0.11, 0.075, 0.055), right, [0.93, 0.93, 0.95], 0, 0.035);
      part(tube(0.006, 0.08, 0.08), right, [1, 0.99, 0.93], 0, 0.087);
      if (food.id === 'coffee')
        part(tube(0.034, 0.071, 0.065), right, [0.58, 0.32, 0.17], 0, 0.043);
      part(tube(0.004, 0.066, 0.066), right, colour, 0, 0.092);
    }
  };

  const wrist = new Quaternion();
  const delta = new Vector3();
  function attach(
    body: Pick<PlayerFigure, 'handAt'>,
    node: TransformNode,
    hand: 0 | 1,
    local: ReturnType<typeof gripOf>,
    scale: number,
  ) {
    const at = body.handAt(hand, node.position, wrist);
    node.setEnabled(at !== null && scale > 0);
    if (!at) return;
    local.offset.rotateByQuaternionToRef(wrist, delta);
    at.addInPlace(delta.scaleInPlace(scale));
    node.scaling.setAll(scale);
    node.rotationQuaternion ??= new Quaternion();
    wrist.multiplyToRef(local.turn, node.rotationQuaternion);
  }
  return {
    show(food, body, timeS, seated = false) {
      if (made !== food.id) make(food);
      if (spoonful) {
        const phase = seated ? timeS % 2.2 : (timeS - 0.6) % 1.3;
        spoonful.setEnabled(
          seated ? phase >= 0.35 && phase < 1.4 : timeS < 4 && phase >= 0 && phase < 0.72,
        );
      }
      const scale = (body.hipM() ?? 0) / 1.0254;
      attach(body, right!, 0, held, scale);
      if (left) attach(body, left, 1, bowlGrip, scale);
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
