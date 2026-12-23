import { describe, expect, test } from 'bun:test';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { applyClassicLook } from '../../src/render/classic-look';

/** three r128 wrote sRGB numbers straight to the framebuffer; Babylon gamma-encodes diffuse. */
const GAMMA = 1 / 2.2;

interface StubWorld {
  reconfigure(change: () => void): void;
  calls: number;
}

function stubWorld(): StubWorld {
  const world: StubWorld = {
    calls: 0,
    reconfigure(change) {
      world.calls++;
      change();
    },
  };
  return world;
}

/** NullEngine has no canvas, so textures come from raw pixels instead of a DynamicTexture. */
function texture(name: string, scene: Scene): RawTexture {
  const rgba = new Uint8Array([255, 255, 255, 255]);
  const raw = RawTexture.CreateRGBATexture(rgba, 1, 1, scene, false, false);
  raw.name = name;
  return raw;
}

function pbr(scene: Scene, name: string, mesh: Mesh): PBRMaterial {
  const material = new PBRMaterial(name, scene);
  mesh.material = material;
  return material;
}

describe('classic look material conversion', () => {
  test('converts linear albedo to gamma diffuse with an independent expectation', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const mesh = new Mesh('wall', scene);
      const material = pbr(scene, 'wall-material', mesh);
      const albedo = new Color3(0.125, 0.4, 0.75);
      material.albedoColor = albedo.clone();
      const world = stubWorld();

      applyClassicLook(scene, world);

      expect(world.calls).toBe(1);
      const standard = mesh.material;
      expect(standard).toBeInstanceOf(StandardMaterial);
      const converted = standard as StandardMaterial;
      const expected = [albedo.r, albedo.g, albedo.b].map(channel => Math.pow(channel, GAMMA));
      expect(converted.diffuseColor.r).toBeCloseTo(expected[0]!, 10);
      expect(converted.diffuseColor.g).toBeCloseTo(expected[1]!, 10);
      expect(converted.diffuseColor.b).toBeCloseTo(expected[2]!, 10);
      expect(converted.specularColor.equals(Color3.Black())).toBe(true);
      expect(converted.emissiveColor.equals(Color3.Black())).toBe(true);
      expect(scene.imageProcessingConfiguration.isEnabled).toBe(false);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('preserves transparency, two-sided lighting, bump and texture space', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const mesh = new Mesh('glass', scene);
      const material = pbr(scene, 'glass-material', mesh);
      material.alpha = 0.4;
      material.transparencyMode = Material.MATERIAL_ALPHABLEND;
      material.backFaceCulling = false;
      material.twoSidedLighting = true;
      const diffuse = texture('glass-albedo', scene);
      diffuse.gammaSpace = true;
      material.albedoTexture = diffuse;
      const bump = texture('glass-normal', scene);
      material.bumpTexture = bump;
      const world = stubWorld();

      applyClassicLook(scene, world);

      const converted = mesh.material as StandardMaterial;
      expect(converted.alpha).toBeCloseTo(0.4, 10);
      expect(converted.transparencyMode).toBe(Material.MATERIAL_ALPHABLEND);
      expect(converted.backFaceCulling).toBe(false);
      expect(converted.twoSidedLighting).toBe(true);
      expect(converted.bumpTexture).toBe(bump);
      expect(converted.diffuseTexture).toBe(diffuse);
      expect(diffuse.gammaSpace).toBe(false);
      expect(converted.useAlphaFromDiffuseTexture).toBe(true);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('keeps the alpha test the exporter wrote (glTF MASK) and nothing else', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const card = new Mesh('static/vegetation/c0_0/colour-ffffff-184', scene);
      const cardMaterial = pbr(scene, 'colour-ffffff-184', card);
      cardMaterial.transparencyMode = Material.MATERIAL_ALPHATEST;
      cardMaterial.alphaCutOff = 0.35;
      const cardTexture = texture('needles', scene);
      cardMaterial.albedoTexture = cardTexture;

      // Same node prefix and an alpha channel, but the exporter wrote no alphaMode: stays opaque.
      const opaque = new Mesh('static/vegetation/c0_0/colour-ffffff-185', scene);
      const opaqueMaterial = pbr(scene, 'colour-ffffff-185', opaque);
      opaqueMaterial.transparencyMode = Material.MATERIAL_OPAQUE;
      const opaqueTexture = texture('opaque-card', scene);
      opaqueMaterial.albedoTexture = opaqueTexture;

      applyClassicLook(scene, stubWorld());

      const convertedCard = card.material as StandardMaterial;
      expect(convertedCard.transparencyMode).toBe(Material.MATERIAL_ALPHATEST);
      expect(convertedCard.alphaCutOff).toBeCloseTo(0.35, 10);
      expect(convertedCard.useAlphaFromDiffuseTexture).toBe(true);
      expect(cardTexture.hasAlpha).toBe(true);

      const convertedOpaque = opaque.material as StandardMaterial;
      expect(convertedOpaque.transparencyMode).toBe(Material.MATERIAL_OPAQUE);
      expect(convertedOpaque.useAlphaFromDiffuseTexture).toBe(false);
      expect(opaqueTexture.hasAlpha).toBe(false);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('lifts the baked premium lawn and hides unfadeable grass clumps', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const lawn = new Mesh('static/shell/c0_0/colour-ffffff-62', scene);
      const lawnMaterial = pbr(scene, 'colour-ffffff-62', lawn);
      const lawnTexture = texture('lawn-detail', scene);
      lawnMaterial.albedoTexture = lawnTexture;

      const clump = new Mesh('static/vegetation/c0_0/vertex-532', scene);
      const clumpMaterial = pbr(scene, 'vertex-532', clump);
      clumpMaterial.albedoTexture = null;
      clump.setVerticesData(VertexBuffer.ColorKind, [0.2, 0.4, 0.1, 1]);

      const card = new Mesh('static/vegetation/c0_0/colour-ffffff-184', scene);
      const cardMaterial = pbr(scene, 'colour-ffffff-184', card);
      cardMaterial.albedoTexture = texture('needles', scene);

      applyClassicLook(scene, stubWorld());

      const convertedLawn = lawn.material as StandardMaterial;
      expect(convertedLawn.diffuseTexture).toBe(lawnTexture);
      expect(convertedLawn.diffuseTexture!.level).toBeCloseTo(1.25, 10);
      expect(clump.isVisible).toBe(false);
      expect(card.isVisible).toBe(true);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('is idempotent and leaves door meshes and their transforms intact', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const door = new Mesh('door/fixture-door', scene);
      const material = pbr(scene, 'door-material', door);
      material.albedoColor = new Color3(0.5, 0.25, 0.1);
      door.position.set(1, 2, 3);
      door.rotation.set(0.1, 0.2, 0.3);
      const world = stubWorld();

      applyClassicLook(scene, world);
      const converted = door.material;
      const materialCount = scene.materials.length;
      applyClassicLook(scene, world);

      expect(world.calls).toBe(1);
      expect(door.material).toBe(converted);
      expect(scene.materials.length).toBe(materialCount);
      expect(door.position.asArray()).toEqual([1, 2, 3]);
      expect(door.rotation.asArray().map(value => Number(value.toFixed(5)))).toEqual([
        0.1, 0.2, 0.3,
      ]);
      expect(door.name).toBe('door/fixture-door');
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
