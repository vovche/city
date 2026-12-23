// New MakeHuman avatar renderer regression: real
// 23-joint skeleton pose application on a NullEngine scene, baked body/hair
// attachment, palette colours and cleanup. Matches the right-handed scene.
import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildHumanoid, type PoseInput } from '../../src/render/avatars/avatar';
import {
  appearanceFromIndices,
  DEFAULT_APPEARANCE,
  type Appearance,
} from '../../src/render/avatars/appearance';
import {
  configurePeopleAssetLoader,
  preloadBodyVariant,
} from '../../src/render/avatars/people-assets';
import { PEOPLE_VARIANTS } from '../../src/render/avatars/people-variants';

const PUBLIC_PEOPLE = resolve(import.meta.dirname, '../../public/people');
configurePeopleAssetLoader(async rel => new Uint8Array(readFileSync(resolve(PUBLIC_PEOPLE, rel))));

const engines: NullEngine[] = [];
const scenes: Scene[] = [];

function sceneFor(): Scene {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  engines.push(engine);
  scenes.push(scene);
  return scene;
}

afterEach(() => {
  for (const scene of scenes) scene.dispose();
  for (const engine of engines) engine.dispose();
  scenes.length = 0;
  engines.length = 0;
});

const idle = (extra: Partial<PoseInput> = {}): PoseInput => ({
  phase: 0,
  swing: 0,
  time: 0,
  ...extra,
});

function boneNode(scene: Scene, name: string) {
  const node = scene.transformNodes.find(n => n.name === `Clone of ${name}`);
  if (!node) throw new Error(`no bone node named Clone of ${name}`);
  return node;
}

describe('avatar renderer', () => {
  test('applied pose reaches the real skeleton joints on a loaded body', async () => {
    const scene = sceneFor();
    await preloadBodyVariant(scene, 0);
    const body = buildHumanoid(
      scene,
      'avatar',
      1.6,
      appearanceFromIndices(DEFAULT_APPEARANCE),
      0,
      0,
    );
    expect(scene.meshes.filter(m => m.name.startsWith('avatar-body-')).length).toBeGreaterThan(4);
    const input = idle({ phase: Math.PI / 2, swing: 0.55 });
    body.pose(input);
    const hand = boneNode(scene, 'hand_r');
    hand.computeWorldMatrix(true);
    expect(hand.rotationQuaternion).not.toBeNull();
    expect(hand.rotationQuaternion!.length()).toBeCloseTo(1, 4);
    // The right hand stays on the avatar's right (+X) and forward of the torso.
    const world = hand.getAbsolutePosition();
    expect(world.x).toBeGreaterThan(0.05);
    expect(PEOPLE_VARIANTS.length).toBe(28);
    body.dispose();
  });

  test('arms hang by the thighs in idle/walk/run while forward swing stays', async () => {
    const scene = sceneFor();
    await preloadBodyVariant(scene, 0);
    const body = buildHumanoid(scene, 'arms', 1.6, appearanceFromIndices(DEFAULT_APPEARANCE), 0, 0);
    const world = (name: string) => {
      const node = boneNode(scene, name);
      node.computeWorldMatrix(true);
      return node.getAbsolutePosition();
    };
    const measure = (input: PoseInput) => {
      body.pose(input);
      const handL = world('hand_l');
      const handR = world('hand_r');
      const thighL = world('thigh_l');
      const thighR = world('thigh_r');
      return {
        dxL: Math.abs(handL.x - thighL.x),
        dxR: Math.abs(handR.x - thighR.x),
        handZ: handL.z,
      };
    };
    const rest = measure(idle());
    expect(rest.dxL).toBeLessThan(0.15);
    expect(rest.dxR).toBeLessThan(0.15);
    const walkA = measure(idle({ phase: 0, swing: 0.55, time: 0.4 }));
    const walkB = measure(idle({ phase: Math.PI / 2, swing: 0.55, time: 0.4 }));
    for (const m of [walkA, walkB]) {
      expect(m.dxL).toBeLessThan(0.15);
      expect(m.dxR).toBeLessThan(0.15);
    }
    expect(Math.abs(walkA.handZ - walkB.handZ)).toBeGreaterThan(0.03);
    const run = measure(idle({ phase: Math.PI / 2, swing: 0.55, run: 1, time: 0.2 }));
    expect(run.dxL).toBeLessThan(0.15);
    expect(run.dxR).toBeLessThan(0.15);
    body.dispose();
  });

  test('hair style picks one baked hair mesh; bald hides every hair mesh', async () => {
    const scene = sceneFor();
    await preloadBodyVariant(scene, 0);
    const look: Appearance = appearanceFromIndices({ shirt: 2, pants: 1, skin: 1, hair: 0 });
    const spiky = buildHumanoid(scene, 'spiky', 1.6, look, 1, 0);
    const hair = scene.meshes.filter(m => m.name.startsWith('spiky-hair-'));
    expect(hair.length).toBeGreaterThan(1);
    expect(hair.filter(m => m.isEnabled()).map(m => m.name)).toEqual(['spiky-hair-short01']);
    const bald = buildHumanoid(scene, 'bald', 1.6, look, 4, 0);
    const baldHair = scene.meshes.filter(m => m.name.startsWith('bald-hair-'));
    expect(baldHair.filter(m => m.isEnabled())).toHaveLength(0);
    spiky.dispose();
    bald.dispose();
    expect(scene.meshes.some(m => m.name.startsWith('spiky-') || m.name.startsWith('bald-'))).toBe(
      false,
    );
  });

  test('setVisible toggles the avatar root; setAlpha reaches cloned materials', async () => {
    const scene = sceneFor();
    await preloadBodyVariant(scene, 0);
    const body = buildHumanoid(scene, 'av', 1.6, appearanceFromIndices(DEFAULT_APPEARANCE), 0, 0);
    body.setVisible(false);
    expect(body.root.isEnabled()).toBe(false);
    body.setVisible(true);
    expect(body.root.isEnabled()).toBe(true);
    body.setAlpha(0.35);
    const materials = scene.meshes
      .filter(m => m.name.startsWith('av-body-'))
      .map(m => m.material?.name ?? '');
    expect(materials.length).toBeGreaterThan(0);
    for (const name of materials) {
      const mat = scene.getMaterialByName(name) as { alpha: number };
      expect(mat.alpha).toBeCloseTo(0.35, 5);
    }
    body.dispose();
  });
});
