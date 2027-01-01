// The drawn body of a fighter: the finer cut of the player's bodies, a service to the ring only. The
// joints come from src/fight/body, in the space of the ring; here they get clothes, gloves, a shadow.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import type { Body, Bones } from '../../fight/body/skeleton';
import { parseCrowd, rigOf, type CrowdData } from '../avatars/crowd-data';
import { levelOf } from '../avatars/crowd-format';
import { createCrowdPose, writeBones, type BodyPlace } from '../avatars/crowd-pose';
import { createCrowdRenderer } from '../avatars/crowd-renderer';
import { readPeopleFile } from '../avatars/people-assets';
import { BONE, BONE_PARENT } from '../avatars/people-bones';
import { createPlayerArtTexture } from '../avatars/player-art-texture';
import type { PlayerLook } from '../avatars/player-look';
import { outfitOf } from '../avatars/player-outfit';
import { createGloves } from './gloves';

const SHADOW_M = 0.46;
/** Height of the hips at which the shadow under a flying body is gone, m. */
const SHADOW_FADE_M = 2.6;

/** Where the ring stands in the world. */
export interface RingPlace {
  x: number;
  y: number;
  z: number;
  /** Turn of the ring about y, rad. */
  yaw: number;
}

export interface FighterFigure {
  readonly bones: Bones;
  readonly heightM: number;
  draw(body: Body): void;
  setEnabled(on: boolean): void;
  dispose(): void;
}

export async function loadFighter(body: 'man' | 'woman'): Promise<CrowdData> {
  return parseCrowd(await readPeopleFile(`player/${body}.bin`), MeshoptDecoder);
}

function bonesOf(data: CrowdData): Bones {
  const restPlace = rigOf(data, 0);
  const local = new Float32Array(restPlace);
  BONE_PARENT.forEach((parent, i) => {
    if (parent >= 0) for (let k = 0; k < 3; k++) local[i * 3 + k]! -= restPlace[parent * 3 + k]!;
  });
  return { local, restPlace, hipM: restPlace[BONE.pelvis * 3 + 1]! };
}

export function createFighterFigure(
  scene: Scene,
  data: CrowdData,
  look: PlayerLook,
  gloveColor: number,
  ring: RingPlace,
  corner: number,
): FighterFigure {
  const renderer = createCrowdRenderer(scene, data, {
    name: `ped-crowd-fighter-${corner}`,
    rows: 1,
  });
  const shape = data.manifest.shapes[0]!;
  const bones = bonesOf(data);
  const outfit = outfitOf({ ...look, gloves: 'none' });
  renderer.setLook(0, outfit, shape);
  const art = look.art ? createPlayerArtTexture(scene) : null;
  if (art) {
    art.update(look.art!);
    renderer.setArt(art.texture);
  }
  renderer.beginList();
  for (const part of outfit.parts) {
    const levels = shape.parts[part];
    if (levels && part !== 'hands') renderer.add(levelOf(levels, 0), 0);
  }
  renderer.endList();
  renderer.shadows.setRows(1);
  const gloves = createGloves(scene, bones.restPlace, gloveColor);
  const turn = Quaternion.RotationYawPitchRoll(ring.yaw, 0, 0);
  const place: BodyPlace = {
    ...createCrowdPose(),
    root: new Float32Array([turn.x, turn.y, turn.z, turn.w]),
    x: ring.x,
    y: ring.y,
    z: ring.z,
  };
  const hips = new Vector3();

  return {
    bones,
    heightM: shape.heightM,
    draw(body) {
      writeBones(bones, place, body.place, body.turn, renderer.rows, 0);
      gloves.place(renderer.rows);
      Vector3.FromArrayToRef(body.place, BONE.pelvis * 3, hips);
      const high = hips.y;
      hips.rotateByQuaternionToRef(turn, hips);
      const fade = Math.max(0, 1 - Math.max(0, high - bones.hipM) / SHADOW_FADE_M);
      renderer.setGround(0, ring.x + hips.x, ring.y, ring.z + hips.z, SHADOW_M * fade);
      renderer.uploadRows(0, 1);
      const eye = scene.activeCamera?.globalPosition;
      if (eye) renderer.shadows.setEye(eye);
    },
    setEnabled(on) {
      renderer.mesh.setEnabled(on);
      renderer.shadows.setRows(on ? 1 : 0);
      gloves.setEnabled(on);
    },
    dispose() {
      gloves.dispose();
      art?.texture.dispose();
      renderer.dispose();
    },
  };
}
