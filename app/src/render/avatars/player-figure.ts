// The own body: one figure of the crowd renderer in a finer cut, with its soft shadow. The file of a
// body (public/people/player) is fetched when the body is first seen: a driver never pays for it.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { swimLiftM } from '../../drive/swim';
import { parseCrowd, rigOf } from './crowd-data';
import { BONE } from './people-bones';
import { levelOf, type ShapePieces } from './crowd-format';
import {
  BONE_FLOATS,
  createCrowdPose,
  createCrowdRig,
  writeCrowdPose,
  type CrowdRig,
} from './crowd-pose';
import { createCrowdRenderer, type CrowdRenderer } from './crowd-renderer';
import { readPeopleFile } from './people-assets';
import { createHandcuffs, holdBehind, holdUp, type Handcuffs } from './handcuffs';
import { clipPlace, hasClip, type ClipName, type ClipPlace } from './people-clips';
import { loadClips, loadMoves } from './people-motion';
import { DEFAULT_LOOK, type PlayerLook } from './player-look';
import { createPlayerMotion, type ActOptions, type PlayerStep } from './player-motion';
import { outfitOf } from './player-outfit';
import { PLAYER_BODIES, type PlayerBody } from './player-wardrobe';

const SHADOW_PER_M = 0.21;
/** Height above the ground at which the shadow is gone, m. */
const SHADOW_FADE_M = 2.5;
/** The body looks to +z, the game to -z. */
const TURNED = Quaternion.RotationYawPitchRoll(Math.PI, 0, 0);
const TALLEST = Math.max(...Object.values(PLAYER_BODIES).map(b => b.heightM));

export interface PlayerFigure {
  /** Middle of the body, `height` tall; whoever moves the player places it. */
  readonly root: Mesh;
  /** Height of the tallest body, m; children are smaller in proportion. */
  setHeight(height: number): void;
  setLook(look: PlayerLook): void;
  setVisible(visible: boolean): void;
  /** Fetches the body although nobody sees it yet. */
  preload(): void;
  /** Hands behind the back in handcuffs. */
  setCuffs(on: boolean): void;
  /** Hands up: gives up. */
  setRaised(on: boolean): void;
  /** Moves the body and puts it where `root` stands; `groundY` is under the feet. */
  step(step: PlayerStep, groundY: number): void;
  /** Plays a move; see player-motion.ts. */
  act(name: ClipName, options?: ActOptions): void;
  stopAct(): void;
  acting(): ClipName | null;
  /** A scene shows exactly this moment of a clip, until null. */
  hold(
    moment: {
      clip: ClipName;
      timeS: number;
      target?: import('./reach').HandTarget | undefined;
    } | null,
  ): void;
  /** Where a clip has the pelvis at a time, in metres of this body; null while it is not loaded. */
  placeIn(clip: ClipName, timeS: number): ClipPlace | null;
  /** Height of the hips of this body standing, m; null while it is not loaded. */
  hipM(): number | null;
  /** Last drawn wrist position and rotation, right (0) or left (1); null while unseen. */
  handAt(hand: 0 | 1, out: Vector3, rotation: Quaternion): Vector3 | null;
  /** Whether the body is loaded and drawn. */
  ready(): boolean;
  dispose(): void;
}

interface Loaded {
  body: PlayerBody;
  shape: ShapePieces;
  rig: CrowdRig;
  renderer: CrowdRenderer;
}

export function createPlayerFigure(scene: Scene, name: string, height: number): PlayerFigure {
  const root = new Mesh(name, scene);
  root.isPickable = false;
  let tall = height;
  let look = DEFAULT_LOOK;
  let visible = true;
  let disposed = false;
  let loaded: Loaded | null = null;
  let loading: PlayerBody | null = null;
  const pose = createCrowdPose();
  const motion = createPlayerMotion();
  const turn = new Quaternion();
  let groundY = 0;
  let cuffs: Handcuffs | null = null;
  let cuffed = false;
  let raised = false;

  const dress = ({ renderer, shape }: Loaded): void => {
    const outfit = outfitOf(look);
    renderer.setLook(0, outfit, shape);
    renderer.beginList();
    for (const part of outfit.parts) {
      const levels = shape.parts[part];
      if (levels) renderer.add(levelOf(levels, 0), 0);
    }
    renderer.endList();
  };

  const draw = ({ renderer, rig, shape }: Loaded): void => {
    const { heightM } = shape;
    pose.scale = tall / TALLEST;
    if (root.rotationQuaternion) turn.copyFrom(root.rotationQuaternion);
    else {
      const { x, y, z } = root.rotation;
      Quaternion.RotationYawPitchRollToRef(y, x, z, turn);
    }
    const down = new Vector3(0, -tall / 2, 0).applyRotationQuaternionInPlace(turn);
    const lift = pose.y;
    pose.x = root.position.x + down.x;
    pose.y = root.position.y + down.y + lift;
    pose.z = root.position.z + down.z;
    const feetY = root.position.y + down.y;
    turn.multiplyInPlace(TURNED);
    turn.toArray(pose.root);
    if (cuffed) holdBehind(pose);
    else if (raised) holdUp(pose);
    writeCrowdPose(rig, pose, renderer.rows, 0);
    cuffs?.place(renderer.rows, visible && cuffed);
    const fade = Math.max(0, 1 - Math.max(0, feetY - groundY) / SHADOW_FADE_M);
    renderer.setGround(0, pose.x, groundY, pose.z, heightM * pose.scale * SHADOW_PER_M * fade);
    renderer.uploadRows(0, 1);
    const eye = scene.activeCamera?.globalPosition;
    if (eye) renderer.shadows.setEye(eye);
  };

  const show = (): void => {
    const shown = visible && loaded !== null;
    if (loaded) loaded.renderer.mesh.setEnabled(shown);
    loaded?.renderer.shadows.setRows(shown ? 1 : 0);
  };

  const load = async (body: PlayerBody): Promise<void> => {
    const [data, clips] = await Promise.all([
      readPeopleFile(`player/${body}.bin`).then(file => parseCrowd(file, MeshoptDecoder)),
      loadClips(),
    ]);
    if (disposed || scene.isDisposed || look.body !== body) return;
    const renderer = createCrowdRenderer(scene, data, { name: 'ped-crowd-player', rows: 1 });
    const shape = data.manifest.shapes[0]!;
    loaded?.renderer.dispose();
    loaded = { body, shape, rig: createCrowdRig(rigOf(data, 0), clips, body), renderer };
    dress(loaded);
    draw(loaded);
    show();
    void loadMoves(clips);
  };
  /** Until another body arrives, the old one stays. */
  const ensure = (unseen = false): void => {
    if ((!visible && !unseen) || disposed || loaded?.body === look.body || loading === look.body)
      return;
    const body = look.body;
    loading = body;
    load(body)
      .catch((error: unknown) => console.warn(`player body: ${String(error)}`))
      .finally(() => {
        if (loading === body) loading = null;
      });
  };

  return {
    root,
    setHeight(next) {
      tall = next;
    },
    setLook(next) {
      look = next;
      if (loaded?.body === look.body) dress(loaded);
      ensure();
    },
    setVisible(next) {
      if (visible !== next) {
        visible = next;
        root.setEnabled(next);
        show();
      }
      ensure();
    },
    preload: () => ensure(true),
    setRaised(on) {
      raised = on;
      if (!on && !cuffed) pose.arms[0].weight = pose.arms[1].weight = 0;
    },
    setCuffs(on) {
      cuffed = on;
      if (on) cuffs ??= createHandcuffs(scene);
      else {
        cuffs?.dispose();
        cuffs = null;
        pose.arms[0].weight = pose.arms[1].weight = 0;
      }
    },
    step(step, ground) {
      groundY = ground;
      pose.y = 0;
      if (!loaded || !visible) return;
      pose.scale = tall / TALLEST;
      motion.step(loaded.rig, pose, step);
      if (step.swim && motion.playing() === null && hasClip(loaded.rig.clips, 'swim')) {
        pose.y = swimLiftM(loaded.rig.hipM * pose.scale);
        // No shadow floats in the river.
        groundY = -Infinity;
      }
      draw(loaded);
    },
    act: motion.act,
    stopAct: motion.stop,
    acting: motion.playing,
    hold(moment) {
      pose.target = moment?.target;
      motion.hold(moment);
    },
    placeIn(clip, timeS) {
      if (!loaded || !hasClip(loaded.rig.clips, clip)) return null;
      const { x, y, z, yaw } = clipPlace(loaded.rig.clips, clip, timeS);
      const hipM = loaded.rig.hipM * (tall / TALLEST);
      return { x: x * hipM, y: y * hipM, z: z * hipM, yaw };
    },
    hipM: () => (loaded ? loaded.rig.hipM * (tall / TALLEST) : null),
    handAt(hand, out, rotation) {
      if (!loaded || !visible) return null;
      const bone = hand === 0 ? BONE.hand_r : BONE.hand_l;
      const at = bone * BONE_FLOATS;
      const { rows } = loaded.renderer;
      Quaternion.FromArrayToRef(rows, at, rotation);
      Vector3.FromArrayToRef(loaded.rig.restPlace, bone * 3, out);
      out.scaleInPlace(rows[at + 7]!).rotateByQuaternionToRef(rotation, out);
      return out.addInPlaceFromFloats(rows[at + 4]!, rows[at + 5]!, rows[at + 6]!);
    },
    ready: () => loaded !== null && visible,
    dispose() {
      if (disposed) return;
      disposed = true;
      cuffs?.dispose();
      loaded?.renderer.dispose();
      loaded = null;
      root.dispose();
    },
  };
}
