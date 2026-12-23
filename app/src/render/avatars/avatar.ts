// MakeHuman-based avatar renderer behind
// one small interface: root, pose(), setAlpha(), setVisible(), dispose().
// Bodies load on demand from baked per-variant GLBs.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Skeleton } from '@babylonjs/core/Bones/skeleton';
import type { Scene } from '@babylonjs/core/scene';
import type { Appearance } from './appearance';
import { applyRigPose, PEOPLE_BONES, sampleLocomotion, type RigBinding } from './people-anim';
import { bodyTemplateIfReady, loadBodyTemplate } from './people-assets';
import {
  prepareBodyTemplateMaterials,
  setupAvatarMaterials,
  type AvatarMaterialSet,
} from './people-materials';
import { applyArmHangingCorrection, contentRestPrefix } from './people-arm-pose';
import { PHASE_PER_METRE, WALK_SWING, type PoseInput } from './people-pose';
import { PEOPLE_VARIANTS } from './people-variants';

export { FULL_SWING_SPEED, PHASE_PER_METRE, WALK_SWING } from './people-pose';
export type { PoseInput } from './people-pose';

const WALK_DURATION_S = 2;
const WALK_TRAVEL_M = 2.4;
const RUN_DURATION_S = 4 / 3;
const RUN_CYCLE_M = 6;
/** Clip time per radian of `phase` so feet roughly match ground travel. */
const WALK_TIME_PER_RAD = WALK_DURATION_S / (PHASE_PER_METRE * WALK_TRAVEL_M);
const RUN_TIME_PER_RAD = RUN_DURATION_S / (PHASE_PER_METRE * RUN_CYCLE_M);
const SAM_REF_HEIGHT_M = 1.78;
const CONTENT_TURN = Quaternion.RotationAxis(new Vector3(0, 1, 0), Math.PI);
const HAIR_STYLE_NAMES = [
  'short04',
  'short01',
  'long01',
  'fedora',
  null,
  'bob02',
  'ponytail01',
  'braid01',
] as const;

export interface Humanoid {
  readonly root: Mesh;
  pose(input: PoseInput): void;
  setAlpha(alpha: number): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

function normalizeVariantIndex(value: number): number {
  const count = PEOPLE_VARIANTS.length;
  if (!Number.isFinite(value)) return 0;
  return ((Math.trunc(value) % count) + count) % count;
}

function stripClonePrefix(name: string): string {
  return name.startsWith('Clone of ') ? name.slice('Clone of '.length) : name;
}

/** Builds one avatar for a baked body variant; meshes attach when loaded. */
export function buildHumanoid(
  scene: Scene,
  rootName: string,
  height: number,
  appearance: Appearance,
  hairStyle = 0,
  bodyIndex = 0,
): Humanoid {
  const variantId = normalizeVariantIndex(bodyIndex);
  const variant = PEOPLE_VARIANTS[variantId]!;
  const root = new Mesh(rootName, scene);
  root.isPickable = false;
  const content = new TransformNode(`${rootName}-content`, scene);
  content.parent = root;
  content.rotationQuaternion = CONTENT_TURN.clone();
  content.scaling.setAll(height / variant.heightM);
  content.position.y = -height / 2;

  let disposed = false;
  let visible = true;
  let alpha = 1;
  const activeHairStyle = Number.isFinite(hairStyle) ? Math.trunc(hairStyle) : 0;
  let materials: AvatarMaterialSet | null = null;
  let rig: RigBinding | null = null;
  let skeleton: Skeleton | null = null;
  let hairMeshes: { style: string; mesh: AbstractMesh }[] = [];
  let lastInput: PoseInput | null = null;
  const poseRot = new Float32Array(PEOPLE_BONES.length * 4);
  const posePelvis = new Float32Array(3);

  const wantedHair = HAIR_STYLE_NAMES[activeHairStyle] ?? null;
  const applyHairVisibility = (): void => {
    for (const { style, mesh } of hairMeshes) mesh.setEnabled(style === wantedHair);
  };

  const applySkeletonPose = (input: PoseInput): void => {
    if (!rig) return;
    const runWeight = Math.min(1, Math.max(0, input.run ?? 0));
    const walkWeight = Math.min(1, Math.max(0, input.swing / WALK_SWING)) * (1 - runWeight);
    const walkTime = input.phase * WALK_TIME_PER_RAD;
    const runTime = input.phase * RUN_TIME_PER_RAD;
    sampleLocomotion(
      input.time,
      'walk',
      walkTime,
      walkWeight,
      'run',
      runTime,
      runWeight,
      poseRot,
      posePelvis,
    );
    applyArmHangingCorrection(rig, poseRot);
    applyRigPose(rig, poseRot, posePelvis, variant.heightM / SAM_REF_HEIGHT_M);
  };

  const attach = (container: AssetContainer): void => {
    if (disposed || scene.isDisposed) return;
    prepareBodyTemplateMaterials(scene, container, variant);
    const entries = container.instantiateModelsToScene(undefined, false);
    const clonedRoot = entries.rootNodes[0];
    if (!clonedRoot) return;
    clonedRoot.name = `${rootName}-asset`;
    clonedRoot.parent = content;
    const bodyMeshes: Mesh[] = [];
    let bodyCount = 0;
    for (const child of clonedRoot.getDescendants(false)) {
      if (!(child instanceof Mesh)) continue;
      child.isPickable = false;
      const raw = stripClonePrefix(child.name);
      if (raw.startsWith('hair-')) {
        const style = raw.slice('hair-'.length);
        child.name = `${rootName}-hair-${style}`;
        hairMeshes.push({ style, mesh: child });
      } else {
        child.name = `${rootName}-body-${bodyCount++}`;
      }
      bodyMeshes.push(child);
    }
    materials = setupAvatarMaterials(scene, variant, appearance, bodyMeshes, wantedHair);
    materials.setAlpha(alpha);
    applyHairVisibility();
    const clonedSkeleton = entries.skeletons[0] ?? null;
    skeleton = clonedSkeleton;
    if (clonedSkeleton) {
      clonedSkeleton.name = `${rootName}-rig`;
      const nodes: TransformNode[] = [];
      const restQuats: Quaternion[] = [];
      const restPos: Vector3[] = [];
      for (const boneName of PEOPLE_BONES) {
        const bone = clonedSkeleton.bones.find(b => b.name === boneName);
        const node = bone?.getTransformNode() as TransformNode | null | undefined;
        if (!node) throw new Error(`avatar rig missing bone ${boneName}`);
        const restQ =
          node.rotationQuaternion?.clone() ??
          Quaternion.RotationYawPitchRoll(node.rotation.y, node.rotation.x, node.rotation.z);
        node.rotationQuaternion = restQ.clone();
        nodes.push(node);
        restQuats.push(restQ);
        restPos.push(node.position.clone());
      }
      rig = { nodes, restQuats, restPos, restPrefix: contentRestPrefix(nodes[0]!, content) };
    }
    root.setEnabled(visible);
    if (lastInput) applySkeletonPose(lastInput);
  };

  const ready = bodyTemplateIfReady(scene, variantId);
  if (ready) {
    try {
      attach(ready);
    } catch (error) {
      console.warn(`avatar ${rootName}: ${error instanceof Error ? error.message : String(error)}`);
    }
  } else {
    loadBodyTemplate(scene, variantId)
      .then(container => {
        if (!disposed && !scene.isDisposed && !rig) {
          try {
            attach(container);
          } catch (error) {
            console.warn(
              `avatar ${rootName}: ${error instanceof Error ? error.message : String(error)}`,
            );
          }
        }
      })
      .catch(error => {
        if (!disposed && !scene.isDisposed) {
          console.warn(
            `avatar ${rootName}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      });
  }

  return {
    root,
    pose(input: PoseInput): void {
      lastInput = input;
      applySkeletonPose(input);
    },
    setAlpha(next: number): void {
      alpha = next;
      materials?.setAlpha(next);
    },
    setVisible(next: boolean): void {
      visible = next;
      root.setEnabled(next);
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      root.dispose(false, false);
      materials?.dispose();
      materials = null;
      try {
        skeleton?.dispose();
      } catch {
        // Skeleton may already be released with the mesh hierarchy.
      }
      skeleton = null;
      rig = null;
      hairMeshes = [];
    },
  };
}
