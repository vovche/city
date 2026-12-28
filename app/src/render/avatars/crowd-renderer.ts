// Draws the crowd: one row of the bone texture per person or animal, one index list for everybody.
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { ThinEngine } from '@babylonjs/core/Engines/thinEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { CrowdData } from './crowd-data';
import { VERTEX_WORDS, type PieceRange } from './crowd-format';
import {
  CROWD_ROWS,
  CrowdPlugin,
  GEOMETRY_TEXTURE_WIDTH,
  GROUND_TEXEL,
  PALETTE_TEXEL,
  PRINT_TEXEL,
  ROW_TEXELS,
  SECOND_HAND_BIT,
  VERTEX_BITS,
} from './crowd-material';
import { createWebGL1Crowd } from './crowd-webgl1';
import { createAttributelessMesh } from './crowd-mesh';
import { createCrowdShadows, type CrowdShadows } from './crowd-shadow';

export const ROW_FLOATS = ROW_TEXELS * 4;
const FIRST_INDEX_CAPACITY = 60_000;

export interface CrowdRenderer {
  mesh: Mesh;
  /** The rows, ROW_FLOATS each; write, then `uploadRows`. */
  rows: Float32Array;
  shadows: CrowdShadows;
  setLook(
    row: number,
    look: { palette: readonly number[]; pattern: number; patternColor: number },
    shape: { heightM: number; chestM: number },
  ): void;
  setArt(texture: BaseTexture | null): void;
  setGround(row: number, x: number, y: number, z: number, radiusM: number): void;
  uploadRows(from: number, to: number): void;
  /** The index list is rebuilt between `beginList` and `endList`. */
  beginList(): void;
  add(piece: PieceRange, row: number, secondHand?: boolean): void;
  endList(): void;
  /** Sends rows `from` … `to` of the geometry texture, after more vertices were decoded. */
  uploadGeometry(from: number, to: number): void;
  dispose(): void;
}

export interface CrowdRendererOptions {
  /** Name of the mesh and the material; the light knows the crowd by how it starts. */
  name: string;
  rows: number;
}
const EVERYBODY: CrowdRendererOptions = {
  name: 'ped-crowd',
  rows: CROWD_ROWS,
};

export function createCrowdRenderer(
  scene: Scene,
  data: CrowdData,
  { name, rows: rowCount }: CrowdRendererOptions = EVERYBODY,
): CrowdRenderer {
  // Both real engines have `updateTextureData`; only their common type lacks it.
  const engine = scene.getEngine() as ThinEngine;
  const rows = new Float32Array(ROW_FLOATS * rowCount);
  const people: Pick<CrowdRenderer, 'rows' | 'setLook' | 'setGround'> = {
    rows,
    setLook(row, { palette, pattern, patternColor }, { heightM, chestM }) {
      const at = row * ROW_FLOATS;
      for (let i = 0; i < palette.length; i++) rows[at + PALETTE_TEXEL * 4 + i] = palette[i]!;
      rows[at + PRINT_TEXEL * 4] = pattern;
      rows[at + PRINT_TEXEL * 4 + 1] = patternColor;
      rows[at + PRINT_TEXEL * 4 + 2] = 1 / heightM;
      rows[at + PRINT_TEXEL * 4 + 3] = chestM;
    },
    setGround(row, x, y, z, radiusM) {
      const at = row * ROW_FLOATS + GROUND_TEXEL * 4;
      rows[at] = x;
      rows[at + 1] = y;
      rows[at + 2] = z;
      rows[at + 3] = radiusM;
    },
  };
  const material = new StandardMaterial(name, scene);
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  if (engine.webGLVersion === 1)
    return { ...people, ...createWebGL1Crowd(scene, data, material, rows, rowCount) };

  const height = Math.ceil(data.vertices.length / VERTEX_WORDS / GEOMETRY_TEXTURE_WIDTH);
  const texels = new Uint32Array(GEOMETRY_TEXTURE_WIDTH * height * 4);
  texels.set(data.vertices);
  // The decoder's copy is no longer needed; the near file is decoded into the texture's.
  data.vertices = texels;
  const nearest = Constants.TEXTURE_NEAREST_SAMPLINGMODE;
  const geometry = new RawTexture(
    texels,
    GEOMETRY_TEXTURE_WIDTH,
    height,
    Constants.TEXTUREFORMAT_RGBA_INTEGER,
    scene,
    false,
    false,
    nearest,
    Constants.TEXTURETYPE_UNSIGNED_INTEGER,
  );
  const rowTexture = new RawTexture(
    rows,
    ROW_TEXELS,
    rowCount,
    Constants.TEXTUREFORMAT_RGBA,
    scene,
    false,
    false,
    nearest,
    Constants.TEXTURETYPE_FLOAT,
  );

  const plugin = new CrowdPlugin(material, { geometry, rows: rowTexture });

  let list = new Uint32Array(FIRST_INDEX_CAPACITY);
  let count = 0;
  const { mesh, upload, dispose } = createAttributelessMesh(name, scene, list, true);
  mesh.material = material;
  mesh.receiveShadows = true;
  const shadows = createCrowdShadows(scene, rowTexture, rowCount);

  return {
    ...people,
    mesh,
    shadows,
    setArt: texture => plugin.setArt(texture),
    uploadRows(from, to) {
      const texture = rowTexture.getInternalTexture();
      if (!texture || to <= from) return;
      const part = rows.subarray(from * ROW_FLOATS, to * ROW_FLOATS);
      engine.updateTextureData(texture, part, 0, from, ROW_TEXELS, to - from);
    },
    beginList() {
      count = 0;
    },
    add(piece, row, secondHand = false) {
      if (count + piece.count > list.length) {
        const larger = new Uint32Array(Math.max(list.length * 2, count + piece.count));
        larger.set(list);
        list = larger;
      }
      const tag = (row << VERTEX_BITS) | (secondHand ? SECOND_HAND_BIT : 0);
      const { indices } = data;
      const end = piece.first + piece.count;
      for (let i = piece.first; i < end; i++) list[count++] = indices[i]! | tag;
    },
    endList: () => upload(list, count),
    uploadGeometry(from, to) {
      const texture = geometry.getInternalTexture();
      if (!texture) return;
      const rowWords = GEOMETRY_TEXTURE_WIDTH * VERTEX_WORDS;
      const part = texels.subarray(from * rowWords, to * rowWords);
      engine.updateTextureData(texture, part, 0, from, GEOMETRY_TEXTURE_WIDTH, to - from);
    },
    dispose() {
      shadows.dispose();
      dispose();
      material.dispose();
      geometry.dispose();
      rowTexture.dispose();
    },
  };
}
