// Visual wrappers for city pedestrians: a cheap crowd LOD (one vertex-coloured
// skinned mesh, ~290 triangles, 23 joints) and a near MakeHuman LOD swapped in
// only for the closest few pedestrians. Both share the same capsule-centre root
// convention and the baked Sam walk/idle clips.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { Skeleton } from '@babylonjs/core/Bones/skeleton';
import type { Scene } from '@babylonjs/core/scene';
import { buildHumanoid, type Humanoid } from './avatars/avatar';
import { sharedCrowdMaterial } from './avatars/people-materials';
import { applyArmHangingCorrection, contentRestPrefix } from './avatars/people-arm-pose';
import {
  applyRigPose,
  PEOPLE_BONES,
  sampleLocomotion,
  type RigBinding,
} from './avatars/people-anim';
import { npcAppearanceFor, type NpcLook } from './avatars/people-looks';
import { PEDESTRIAN_HEIGHT_SCALE } from './pedestrian-network';
import { fallAmount, type Knockdown } from './pedestrian-impact';
import type { PeopleVariant } from './avatars/people-variants';

const CONTENT_TURN = Quaternion.RotationAxis(new Vector3(0, 1, 0), Math.PI);
const WALK_TIME_PER_METRE_S = 2 / 2.4;
const RUN_TIME_PER_METRE_S = 4 / 3 / 6;
const SAM_REF_HEIGHT_M = 1.78;
/** Half thickness of a lying body: on the back or face, and on the side. */
const LIE_HALF_DEPTH_M = 0.13;
const LIE_HALF_WIDTH_M = 0.2;

export interface PedestrianVisualPose {
  distanceWalked: number;
  /** Monotonic seconds for idle/use breathing. */
  time: number;
  moving: boolean;
  running: boolean;
}

export interface PedestrianVisual {
  readonly kind: 'crowd' | 'near';
  readonly root: TransformNode;
  pose(state: PedestrianVisualPose): void;
  dispose(): void;
}

export function pedestrianHeight(variant: PeopleVariant): number {
  return variant.heightM * PEDESTRIAN_HEIGHT_SCALE;
}

/**
 * Places a capsule-centre root over its feet. A knocked-down body tips about the
 * ground contact and is lifted by its thickness, so it neither sinks nor floats.
 */
export function placePedestrian(
  root: TransformNode,
  feet: { x: number; y: number; z: number },
  yaw: number,
  height: number,
  knock: Knockdown | null,
): void {
  if (!knock) {
    root.rotationQuaternion = null;
    root.rotation.set(0, yaw, 0);
    root.position.set(feet.x, feet.y + height / 2, feet.z);
    return;
  }
  const angle = (fallAmount(knock.elapsedS) * Math.PI) / 2;
  const facing = Math.abs(Math.sin(yaw) * knock.dirX + Math.cos(yaw) * knock.dirZ);
  const thickness = LIE_HALF_WIDTH_M + (LIE_HALF_DEPTH_M - LIE_HALF_WIDTH_M) * facing;
  const reach = (Math.sin(angle) * height) / 2;
  root.position.set(
    feet.x + knock.dirX * reach,
    feet.y + (Math.cos(angle) * height) / 2 + Math.sin(angle) * thickness,
    feet.z + knock.dirZ * reach,
  );
  const tilt = Quaternion.RotationAxis(new Vector3(knock.dirZ, 0, -knock.dirX), angle);
  root.rotationQuaternion = tilt.multiply(Quaternion.RotationYawPitchRoll(yaw, 0, 0));
}

function bindBones(skeletonNonce: Skeleton, content: TransformNode): RigBinding {
  const nodes: TransformNode[] = [];
  const restQuats: Quaternion[] = [];
  const restPos: Vector3[] = [];
  for (const boneName of PEOPLE_BONES) {
    const bone = skeletonNonce.bones.find(b => b.name === boneName);
    const node = bone?.getTransformNode() as TransformNode | null | undefined;
    if (!node) throw new Error(`crowd rig missing bone ${boneName}`);
    const restQ =
      node.rotationQuaternion?.clone() ??
      Quaternion.RotationYawPitchRoll(node.rotation.y, node.rotation.x, node.rotation.z);
    node.rotationQuaternion = restQ.clone();
    nodes.push(node);
    restQuats.push(restQ);
    restPos.push(node.position.clone());
  }
  return { nodes, restQuats, restPos, restPrefix: contentRestPrefix(nodes[0]!, content) };
}

/** Cheap crowd LOD from a parsed crowd-XXa/b.glb template (shared material). */
export function createCrowdVisual(
  scene: Scene,
  container: AssetContainer,
  variant: PeopleVariant,
  name: string,
): PedestrianVisual {
  const root = new TransformNode(name, scene);
  const content = new TransformNode(`${name}-content`, scene);
  content.parent = root;
  content.rotationQuaternion = CONTENT_TURN.clone();
  content.scaling.setAll(PEDESTRIAN_HEIGHT_SCALE);
  content.position.y = -pedestrianHeight(variant) / 2;
  const entries = (() => {
    const material = sharedCrowdMaterial(scene);
    for (const templateMesh of container.meshes) {
      if (templateMesh.material) templateMesh.material = material;
    }
    return container.instantiateModelsToScene(undefined, false);
  })();
  const assetRoot = entries.rootNodes[0];
  if (assetRoot) {
    assetRoot.name = `${name}-asset`;
    assetRoot.parent = content;
    for (const descendant of assetRoot.getDescendants(false)) {
      if (descendant instanceof Mesh) {
        descendant.name = `${name}-mesh`;
        descendant.isPickable = false;
      }
    }
  }
  const skeleton = entries.skeletons[0] ?? null;
  const rig = skeleton ? bindBones(skeleton, content) : null;
  const rot = new Float32Array(PEOPLE_BONES.length * 4);
  const pelvis = new Float32Array(3);
  return {
    kind: 'crowd',
    root,
    pose(state: PedestrianVisualPose): void {
      if (!rig) return;
      const runWeight = state.running && state.moving ? 1 : 0;
      const walkWeight = state.moving && !state.running ? 1 : 0;
      sampleLocomotion(
        state.time,
        'walk',
        state.distanceWalked * WALK_TIME_PER_METRE_S,
        walkWeight,
        'run',
        state.distanceWalked * RUN_TIME_PER_METRE_S,
        runWeight,
        rot,
        pelvis,
      );
      applyArmHangingCorrection(rig, rot);
      applyRigPose(rig, rot, pelvis, variant.heightM / SAM_REF_HEIGHT_M);
    },
    dispose(): void {
      root.dispose(false, false);
      try {
        skeleton?.dispose();
      } catch {
        // Already released with the clone hierarchy.
      }
    },
  };
}

/** Near MakeHuman LOD; call only after the variant template is preloaded. */
export function createNearVisual(
  scene: Scene,
  variant: PeopleVariant,
  look: NpcLook,
  name: string,
): PedestrianVisual {
  const appearance = npcAppearanceFor(variant, look);
  let body: Humanoid | null = buildHumanoid(
    scene,
    name,
    pedestrianHeight(variant),
    appearance,
    variant.defaultHairStyle,
    variant.id,
  );
  const root = body.root;
  return {
    kind: 'near',
    root,
    pose(state: PedestrianVisualPose): void {
      body?.pose({
        phase: state.distanceWalked * 1.8,
        swing: state.moving ? 0.55 : 0,
        time: state.time,
        run: state.running && state.moving ? 1 : 0,
      });
    },
    dispose(): void {
      body?.dispose();
      body = null;
    },
  };
}
