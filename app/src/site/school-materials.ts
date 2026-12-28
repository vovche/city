// The school's own look: bell-classic's light (Lambert in display space, hemisphere plus one warm
// sun, no tone mapping) with a sun shadow, indoor fill and soft corner shade. The city's graded PBR
// light washes these flat colours out and lets the sun through the roof, so the site keeps out of it.
// Everything is computed in the school's local metres.
import { Constants } from '@babylonjs/core/Engines/constants';
import { Material } from '@babylonjs/core/Materials/material';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Scene } from '@babylonjs/core/scene';
import { SCHOOL_BUILDINGS, SCHOOL_ROOF_Y } from './school-layout';
import type { SchoolShadow } from './school-shadow';
import { FRAGMENT, VERTEX } from './school-shader';

export type SchoolTime = 'day' | 'dusk' | 'night';

/** bell-classic's sun direction (010-setup.js), school frame. */
export const SCHOOL_SUN = new Vector3(10, 20, 8).normalize();

/** WebGL 1 has no primitive restart, so 16-bit indices cover vertices 0 through 65535. */
const SHORT_VERTEX_COUNT = 65_536;

const hex = (value: string): Color3 => Color3.FromHexString(value);
/** Outdoor light per time of day; indoors the lamps keep the day values. */
const OUTDOOR = {
  day: { sky: hex('#ffffff'), ground: hex('#8a7a66'), hemi: 0.85, sun: hex('#fff2dd'), k: 0.5 },
  dusk: { sky: hex('#c6c4de'), ground: hex('#6d5548'), hemi: 0.65, sun: hex('#ff9a55'), k: 0.4 },
  night: { sky: hex('#7f8cff'), ground: hex('#2a1646'), hemi: 0.3, sun: hex('#9fb2ff'), k: 0.1 },
} as const;

export interface SchoolMaterials {
  /** Replaces the meshes' imported materials, keeping their textures. */
  apply(meshes: readonly AbstractMesh[]): void;
  /** A plain colour with the same light, for the ground and the tree bases. */
  flat(name: string, colour: string): ShaderMaterial;
  /** Another time of day outdoors. */
  setTime(time: SchoolTime): void;
  /** The eye in school metres; faces are lit on the side it sees. */
  setCamera(local: Vector3): void;
  dispose(): void;
}

interface Look {
  texture: BaseTexture | null;
  bump: BaseTexture | null;
  colour: Color3;
  emissive: Color3;
  alpha: number;
  vertexColour: boolean;
}

export function createSchoolMaterials(
  scene: Scene,
  shadow: SchoolShadow,
  time: SchoolTime,
): SchoolMaterials {
  const made = new Map<string, ShaderMaterial>();
  const textures = new Set<BaseTexture>();
  let outdoor = OUTDOOR[time];
  const lightOutdoors = (material: ShaderMaterial): void => {
    material.setColor3('sunColour', outdoor.sun.scale(outdoor.k));
    material.setColor3('skyColour', outdoor.sky.scale(outdoor.hemi));
    material.setColor3('groundColour', outdoor.ground.scale(outdoor.hemi));
  };
  const day = OUTDOOR.day;

  const make = (key: string, look: Look): ShaderMaterial => {
    let material = made.get(key);
    if (material) return material;
    const defines: string[] = [];
    if (look.texture) defines.push('#define DIFFUSE');
    const bump = scene.getEngine().getCaps().standardDerivatives && look.bump;
    if (bump) defines.push('#define BUMP');
    if (look.vertexColour) defines.push('#define VCOLOR');
    material = new ShaderMaterial(
      `school-site/${made.size}`,
      scene,
      { vertexSource: VERTEX, fragmentSource: FRAGMENT },
      {
        attributes: [
          'position',
          'normal',
          ...(look.texture || bump ? ['uv'] : []),
          ...(look.vertexColour ? ['color'] : []),
        ],
        uniforms: [
          'world',
          'worldViewProjection',
          'toSchool',
          'lightMatrix',
          'sunDir',
          'sunColour',
          'skyColour',
          'groundColour',
          'indoorSun',
          'indoorSky',
          'indoorGround',
          'colour',
          'emissive',
          'alpha',
          'cameraLocal',
          'buildings',
          'shadowTexel',
          'roofY',
        ],
        samplers: ['diffuseMap', 'bumpMap', 'shadowMap'],
        defines,
        needAlphaBlending: look.alpha < 1,
      },
    );
    material.backFaceCulling = false;
    material.setVector3('sunDir', SCHOOL_SUN);
    lightOutdoors(material);
    material.setColor3('indoorSun', day.sun.scale(day.k));
    material.setColor3('indoorSky', day.sky.scale(day.hemi));
    material.setColor3('indoorGround', day.ground.scale(day.hemi));
    material.setColor3('colour', look.colour);
    material.setColor3('emissive', look.emissive);
    material.setFloat('alpha', look.alpha);
    material.setArray4(
      'buildings',
      SCHOOL_BUILDINGS.flatMap(b => [b.x0, b.z0, b.x1, b.z1]),
    );
    material.setFloat('roofY', SCHOOL_ROOF_Y);
    if (look.texture) material.setTexture('diffuseMap', look.texture);
    if (bump) material.setTexture('bumpMap', bump);
    shadow.bind(material);
    if (look.alpha < 1) {
      material.transparencyMode = Material.MATERIAL_ALPHABLEND;
      material.alphaMode = Constants.ALPHA_COMBINE;
      material.disableDepthWrite = true;
    }
    made.set(key, material);
    return material;
  };

  return {
    apply(meshes) {
      const replaced = new Set<Material>();
      const shortOnly = !scene.getEngine().getCaps().uintIndices;
      for (const mesh of meshes) {
        // Two walls exceed that range. Babylon still has their original indices on the CPU.
        if (
          shortOnly &&
          mesh instanceof Mesh &&
          !mesh.isUnIndexed &&
          mesh.getTotalVertices() > SHORT_VERTEX_COUNT
        )
          mesh.convertToUnIndexedMesh();
        const source = mesh.material as PBRMaterial | null;
        if (!source) continue;
        const vertexColour = mesh.isVerticesDataPresent(VertexBuffer.ColorKind);
        const texture = source.albedoTexture ?? null;
        const bump = source.bumpTexture ?? null;
        for (const t of [texture, bump]) if (t) textures.add(t);
        if (texture) texture.anisotropicFilteringLevel = 8;
        const linear = source.albedoColor ?? new Color3(1, 1, 1);
        mesh.hasVertexAlpha = false;
        mesh.useVertexColors = vertexColour;
        // Babylon keeps the first mesh's worldViewProjection for a shared material, so the
        // leaves of each swinging door, which have their own transform, need their own.
        const hinge = mesh.parent?.name.startsWith('door/') ? mesh.parent.name : '';
        mesh.material = make(`${source.uniqueId}:${vertexColour}:${hinge}`, {
          texture,
          bump,
          // glTF factors are linear; bell-classic shows its hex colours as they are.
          colour: linear.toGammaSpace(),
          emissive: (source.emissiveColor ?? Color3.Black()).toGammaSpace(),
          alpha: source.alpha,
          vertexColour,
        });
        replaced.add(source);
      }
      for (const source of replaced) source.dispose(false, false);
    },
    flat(name, colour) {
      return make(`flat:${name}`, {
        texture: null,
        bump: null,
        colour: hex(colour),
        emissive: Color3.Black(),
        alpha: 1,
        vertexColour: false,
      });
    },
    setTime(next) {
      outdoor = OUTDOOR[next];
      for (const material of made.values()) {
        lightOutdoors(material);
        material.markDirty();
      }
    },
    setCamera(local) {
      for (const material of made.values()) material.setVector3('cameraLocal', local);
    },
    dispose() {
      for (const material of made.values()) material.dispose(false, false);
      for (const texture of textures) texture.dispose();
      made.clear();
      textures.clear();
    },
  };
}
