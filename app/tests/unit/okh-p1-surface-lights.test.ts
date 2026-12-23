import { expect, test } from 'bun:test';
import { Animation } from '@babylonjs/core/Animations/animation';
import { Skeleton } from '@babylonjs/core/Bones/skeleton';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MorphTargetManager } from '@babylonjs/core/Morph/morphTargetManager';
import { Scene } from '@babylonjs/core/scene';
import { classicSurfaces } from '../../src/render/classic-surfaces';

function fixture() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const baseline = new StandardMaterial('control', scene).maxSimultaneousLights;
  const atlas = new Texture(null, scene);
  function tile(name = 'ground_grass_0') {
    const source = new PBRMaterial(name, scene);
    source.albedoTexture = atlas;
    const mesh = new Mesh('static/okhtyrka/' + name, scene);
    mesh.material = source;
    const convert = (city = true) => classicSurfaces(scene, [source], city, [mesh]).get(source)!;
    return { source, mesh, convert };
  }
  function addLight() {
    new PointLight('light', Vector3.Zero(), scene);
  }
  return { scene, baseline, tile, addLight, dispose: () => engine.dispose() };
}

test('new city surfaces cover scene lights without lowering defaults or rewriting shared hits', () => {
  const { scene, baseline, tile, addLight, dispose } = fixture();
  try {
    expect(tile('ground_field_2').convert().maxSimultaneousLights).toBe(baseline);
    for (let i = 0; i < baseline + 2; i++) addLight();
    const first = tile().convert();
    const initial = scene.lights.length;
    expect(first.maxSimultaneousLights).toBe(initial);
    addLight();
    expect(tile().convert()).toBe(first);
    expect(first.maxSimultaneousLights).toBe(initial);
    expect(tile('ground_grass_1').convert().maxSimultaneousLights).toBe(scene.lights.length);
    const bare = tile('ground_grass_2');
    bare.source.albedoTexture = null;
    expect(bare.convert().maxSimultaneousLights).toBe(scene.lights.length);
  } finally {
    dispose();
  }
});

test('non-city, moving, animated and bumped surfaces keep the default', () => {
  const { scene, baseline, tile, addLight, dispose } = fixture();
  try {
    for (let i = 0; i < baseline + 2; i++) addLight();
    expect(tile().convert(false).maxSimultaneousLights).toBe(baseline);
    const moving = tile();
    moving.mesh.name = 'moving';
    expect(moving.convert().maxSimultaneousLights).toBe(baseline);
    const animated = tile();
    animated.source.animations = [
      new Animation('fade', 'alpha', 30, Animation.ANIMATIONTYPE_FLOAT),
    ];
    expect(animated.convert().maxSimultaneousLights).toBe(baseline);
    const bumped = tile();
    bumped.source.bumpTexture = new Texture(null, scene);
    expect(bumped.convert().maxSimultaneousLights).toBe(baseline);
  } finally {
    dispose();
  }
});

for (const name of ['ground_grass', 'school_turquoise', 'house_brick_red', 'panel_gray_tex_b']) {
  test(`static city ${name} starts with scene lights and keeps its pooled limit`, () => {
    const { scene, baseline, tile, addLight, dispose } = fixture();
    try {
      for (let i = 0; i <= baseline; i++) addLight();
      const first = tile(name);
      const next = tile(name);
      if (name === 'house_brick_red') {
        first.source.albedoTexture = null;
        next.source.albedoTexture = null;
      }
      const standard = first.convert();
      const initial = scene.lights.length;
      expect(standard.maxSimultaneousLights).toBe(initial);
      expect(first.source.maxSimultaneousLights).toBe(baseline);
      addLight();
      expect(next.convert()).toBe(standard);
      expect(standard.maxSimultaneousLights).toBe(initial);
    } finally {
      dispose();
    }
  });
}

for (const name of ['river_atlas', 'panel_gray_tex_b']) {
  test(`static ${name} on a river or baked hero gets scene lights without pooling`, () => {
    const { scene, baseline, tile, addLight, dispose } = fixture();
    try {
      for (let i = 0; i <= baseline; i++) addLight();
      const first = tile(name);
      const next = tile(name);
      if (name === 'panel_gray_tex_b') {
        first.mesh.name = 'hero_lod_a';
        next.mesh.name = 'hero_lod_b';
      }
      const standard = first.convert();
      expect(standard.maxSimultaneousLights).toBe(scene.lights.length);
      expect(next.convert()).not.toBe(standard);
    } finally {
      dispose();
    }
  });
}

test('props, rails and parts of the art models share one material across tiles', () => {
  const { tile, dispose } = fixture();
  try {
    for (const name of ['sign_face', 'pole_wood', 'rail_sleeper'])
      expect(tile(name).convert()).toBe(tile(name).convert());
    const plain = tile('house_brick_red').convert();
    const part = tile('house_brick_red');
    part.mesh.name = 'static/okhtyrka/nb3/house/3';
    expect(part.convert()).toBe(plain);
    const foreign = tile('house_brick_red');
    foreign.mesh.name = 'static/asset/house_brick_red';
    expect(foreign.convert()).not.toBe(plain);
  } finally {
    dispose();
  }
});

test('one live owner vetoes the entire source in either mesh order', () => {
  const { scene, baseline, tile, addLight, dispose } = fixture();
  try {
    for (let i = 0; i <= baseline; i++) addLight();
    const { source, mesh } = tile('panel_gray_tex_b');
    const pooled = tile('panel_gray_tex_b').convert();
    const live = new Mesh('hero/a', scene);
    live.material = source;
    for (const owners of [[mesh, live], [live, mesh], [live], []]) {
      const standard = classicSurfaces(scene, [source], true, owners).get(source)!;
      expect(standard).not.toBe(pooled);
      expect(standard.maxSimultaneousLights).toBe(baseline);
    }
  } finally {
    dispose();
  }
});

test('special surfaces and invalid baked owners keep default lights', () => {
  const { scene, baseline, tile, addLight, dispose } = fixture();
  try {
    for (let i = 0; i <= baseline; i++) addLight();
    for (const name of ['tree_canopy', 'car_paint', 'water', 'region_water']) {
      expect(tile(name).convert().maxSimultaneousLights).toBe(baseline);
    }
    expect(tile('school_turquoise').convert(false).maxSimultaneousLights).toBe(baseline);
    const empty = tile('panel_gray_tex_b');
    empty.mesh.name = 'hero_lod_';
    expect(empty.convert().maxSimultaneousLights).toBe(baseline);
    const bumped = tile('sign_face');
    bumped.source.bumpTexture = new Texture(null, scene);
    expect(bumped.convert().maxSimultaneousLights).toBe(baseline);
    const skinned = tile('panel_gray_tex_b');
    skinned.mesh.skeleton = new Skeleton('actor', 'actor', scene);
    const morphing = tile('ground_grass');
    morphing.mesh.morphTargetManager = new MorphTargetManager(scene);
    const moving = tile('sign_face');
    moving.mesh.animations = [
      new Animation('move', 'position', 30, Animation.ANIMATIONTYPE_VECTOR3),
    ];
    for (const item of [skinned, morphing, moving])
      expect(item.convert().maxSimultaneousLights).toBe(baseline);
  } finally {
    dispose();
  }
});
