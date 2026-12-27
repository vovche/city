// The own body: one figure of the crowd renderer in a finer cut, with its soft shadow. The file of a
// body (public/people/player) is fetched on first use and shared with the seated driver pose.
import { createWheelFigure } from './wheel-figure';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import type { Sole } from '../../drive/footprints';
import { swimLiftM } from '../../drive/swim';
import { parseCrowd, rigOf } from './crowd-data';
import { BONE } from './people-bones';
import { CROWD_BONE_COUNT, levelOf, type ShapePieces } from './crowd-format';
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
import { DEFAULT_LOOK, normalizeLook, type PlayerLook } from './player-look';
import { createPlayerMotion, type ActOptions, type PlayerStep } from './player-motion';
import { createPlayerArtTexture } from './player-art-texture';
import { outfitOf } from './player-outfit';
import { PLAYER_BODIES, type PlayerBody } from './player-wardrobe';

const SHADOW_PER_M = 0.21;
/** Height above the ground at which the shadow is gone, m. */
const SHADOW_FADE_M = 2.5;
/** The neck stays this far behind the eyes of who looks out of the body, m. */
const NECK_BEHIND_M = 0.25;
/** The body looks to +z, the game to -z. */
const TURNED = Quaternion.RotationYawPitchRoll(Math.PI, 0, 0);
const TALLEST = Math.max(...Object.values(PLAYER_BODIES).map(b => b.heightM));

export interface PlayerFigure {
  /** Middle of the body, `height` tall; whoever moves the player places it. */
  readonly root: Mesh;
  readonly wheel: ReturnType<typeof createWheelFigure>;
  /** Height of the tallest body, m; children are smaller in proportion. */
  setHeight(height: number): void;
  setLook(look: PlayerLook): void;
  /** Gameplay-only override, never a field of the editable or saved look. */
  setServiceUniform(uniform: 'police' | 'field' | null): boolean;
  setVisible(visible: boolean): void;
  /** The player looks out of this body: no head, and the collar stays behind the eyes. */
  setEyes(on: boolean): void;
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
      /** Reflect the move in the body's centre plane for the opposite side of a vehicle. */
      mirrorX?: boolean;
      seat?: { y: number; share: number } | undefined;
      target?: import('./reach').HandTarget | undefined;
    } | null,
  ): void;
  /** Where a clip has the pelvis at a time, in metres of this body; null while it is not loaded. */
  placeIn(clip: ClipName, timeS: number): ClipPlace | null;
  /** Height of the hips of this body standing, m; null while it is not loaded. */
  hipM(): number | null;
  /** Last drawn wrist position and rotation, right (0) or left (1); null while unseen. */
  handAt(hand: 0 | 1, out: Vector3, rotation: Quaternion): Vector3 | null;
  /** Where a sole is, right (0) or left (1): how tall the body is, m, or null while unseen. */
  soleAt(foot: 0 | 1, out: Sole): number | null;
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
  let serviceUniform: 'police' | 'field' | null = null;
  let artwork: ReturnType<typeof createPlayerArtTexture> | null = null;
  let visible = true;
  let seat: { y: number; share: number } | undefined;
  let disposed = false;
  let loaded: Loaded | null = null;
  let loading: PlayerBody | null = null;
  const pose = createCrowdPose();
  const motion = createPlayerMotion();
  const turn = new Quaternion();
  let groundY = 0;
  let swims = false;
  let cuffs: Handcuffs | null = null;
  let cuffed = false;
  let raised = false;
  let eyes = false;
  /** A scene holds the body. */
  let held = false;
  const joint = new Vector3();

  let atWheel = false;
  const dress = ({ renderer, shape }: Loaded): void => {
    const outfit = outfitOf(look, serviceUniform, atWheel, eyes && visible);
    if (look.art && !serviceUniform) {
      artwork ??= createPlayerArtTexture(scene);
      artwork.update(look.art);
      renderer.setArt(artwork.texture);
    } else renderer.setArt(null);
    renderer.setLook(0, outfit, shape);
    renderer.beginList();
    for (const part of outfit.parts) {
      const levels = shape.parts[part];
      if (levels) renderer.add(levelOf(levels, 0), 0);
    }
    renderer.endList();
  };

  /** Place of a joint as the rows of the body have it. */
  const jointAt = (rig: CrowdRig, rows: Float32Array, bone: number, out: Vector3): Vector3 => {
    const at = bone * BONE_FLOATS;
    Quaternion.FromArrayToRef(rows, at, turn);
    Vector3.FromArrayToRef(rig.restPlace, bone * 3, out);
    out.scaleInPlace(rows[at + 7]!).rotateByQuaternionToRef(turn, out);
    return out.addInPlaceFromFloats(rows[at + 4]!, rows[at + 5]!, rows[at + 6]!);
  };
  /** A runner leans forward: the whole body gives way, or the eyes would be in its chest. */
  const keepNeckBehind = (rig: CrowdRig, rows: Float32Array): void => {
    jointAt(rig, rows, BONE.neck_01, joint);
    const { x, z } = root.position;
    const dx = x + Math.sin(root.rotation.y) * NECK_BEHIND_M - joint.x;
    const dz = z + Math.cos(root.rotation.y) * NECK_BEHIND_M - joint.z;
    for (let at = 0; at < CROWD_BONE_COUNT * BONE_FLOATS; at += BONE_FLOATS) {
      rows[at + 4]! += dx;
      rows[at + 6]! += dz;
    }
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
    if (seat) pose.y += (seat.y - pose.y) * seat.share;
    pose.z = root.position.z + down.z;
    const feetY = root.position.y + down.y;
    turn.multiplyInPlace(TURNED);
    turn.toArray(pose.root);
    if (cuffed) holdBehind(pose);
    else if (raised) holdUp(pose);
    writeCrowdPose(rig, pose, renderer.rows, 0);
    if (eyes) keepNeckBehind(rig, renderer.rows);
    cuffs?.place(renderer.rows, visible && cuffed);
    const fade = Math.max(0, 1 - Math.max(0, feetY - groundY) / SHADOW_FADE_M);
    renderer.setGround(0, pose.x, groundY, pose.z, heightM * pose.scale * SHADOW_PER_M * fade);
    renderer.uploadRows(0, 1);
    const eye = scene.activeCamera?.globalPosition;
    if (eye) renderer.shadows.setEye(eye);
  };

  const wheel = createWheelFigure(
    () => {
      ensure(true);
      return loaded;
    },
    () => tall / TALLEST,
    inside => {
      atWheel = inside;
      if (loaded) dress(loaded);
    },
  );
  const show = (): void => {
    const shown = visible && loaded !== null;
    // A move or a scene would swing the body through the view; its shadow may stay.
    const inTheWay = eyes && (held || swims || motion.playing() !== null);
    if (loaded) {
      loaded.renderer.mesh.setEnabled(shown && !inTheWay);
      if (!shown || inTheWay) cuffs?.place(loaded.renderer.rows, false);
    }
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
    wheel,
    setHeight(next) {
      tall = next;
    },
    setLook(next) {
      look = normalizeLook(next);
      if (!PLAYER_BODIES[look.body].adult) serviceUniform = null;
      if (loaded?.body === look.body) dress(loaded);
      ensure();
    },
    setServiceUniform(uniform) {
      if (uniform && !PLAYER_BODIES[look.body].adult) return false;
      serviceUniform = uniform;
      if (loaded?.body === look.body) dress(loaded);
      return true;
    },
    setVisible(next) {
      wheel.hide();
      if (visible !== next) {
        visible = next;
        root.setEnabled(next);
        if (loaded && eyes) dress(loaded);
        show();
      }
      ensure();
    },
    setEyes(on) {
      if (eyes === on) return;
      eyes = on;
      if (!loaded) return;
      dress(loaded);
      show();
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
      swims = step.swim === true;
      motion.step(loaded.rig, pose, { ...step, eyes });
      if (step.swim && motion.playing() === null && hasClip(loaded.rig.clips, 'swim')) {
        pose.y = swimLiftM(loaded.rig.hipM * pose.scale);
        // No shadow floats in the river.
        groundY = -Infinity;
      }
      draw(loaded);
      if (eyes) show();
    },
    act: motion.act,
    stopAct: motion.stop,
    acting: motion.playing,
    hold(moment) {
      held = moment !== null;
      pose.mirrorX = moment?.mirrorX ?? false;
      seat = moment?.seat;
      pose.target = moment?.target;
      motion.hold(moment);
    },
    placeIn(clip, timeS) {
      if (!loaded || !hasClip(loaded.rig.clips, clip)) return null;
      const { x, y, z, yaw } = clipPlace(loaded.rig.clips, clip, timeS);
      const hipM = loaded.rig.hipM * (tall / TALLEST);
      return { x: x * hipM, y: y * hipM, z: z * hipM, yaw, hipM };
    },
    hipM: () => (loaded ? loaded.rig.hipM * (tall / TALLEST) : null),
    handAt(hand, out, rotation) {
      if (!loaded || !visible || !loaded.renderer.mesh.isEnabled()) return null;
      const bone = hand === 0 ? BONE.hand_r : BONE.hand_l;
      jointAt(loaded.rig, loaded.renderer.rows, bone, out);
      rotation.copyFrom(turn);
      return out;
    },
    soleAt(foot, out) {
      if (!loaded || !visible) return null;
      const { rig, renderer, shape } = loaded;
      const [heel, toes] = foot === 0 ? [BONE.foot_r, BONE.ball_r] : [BONE.foot_l, BONE.ball_l];
      const { x, y, z } = jointAt(rig, renderer.rows, heel, joint);
      const heelM = rig.restPlace[heel * 3 + 1]! * pose.scale;
      const toesM = rig.restPlace[toes * 3 + 1]! * pose.scale;
      jointAt(rig, renderer.rows, toes, joint);
      out.x = (x + joint.x) / 2;
      out.y = pose.y;
      out.z = (z + joint.z) / 2;
      out.yaw = Math.atan2(x - joint.x, z - joint.z);
      out.lift = Math.min(y - heelM, joint.y - toesM) - pose.y;
      return shape.heightM * pose.scale;
    },
    ready: () => loaded !== null && visible,
    dispose() {
      if (disposed) return;
      disposed = true;
      artwork?.texture.dispose();
      cuffs?.dispose();
      loaded?.renderer.dispose();
      loaded = null;
      root.dispose();
    },
  };
}
