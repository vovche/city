// The sun shadow map of the streets around the player (medium and high quality).
//
// The city stands still, so its shadows are drawn once into a depth map around the player and used
// for many frames; the map is drawn again only after the player went some metres, or a tile came or
// went. A new map grows on a spare texture over a few frames, so no single frame pays for it.
// Every city surface reads the map through the heightfield plugin. Beyond its reach the coarse
// height map takes over.
import { Constants } from '@babylonjs/core/Engines/constants';
import '@babylonjs/core/Engines/Extensions/engine.renderTarget';
import type { RenderTargetWrapper } from '@babylonjs/core/Engines/renderTargetWrapper';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ThinTexture } from '@babylonjs/core/Materials/Textures/thinTexture';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { casterRevision } from './caster-revision';
import { selectSunCasters, cutoutTexture } from './sun-casters';
import { aimSunView, createSunView, type SunView, type SunViewSize, type Vec3 } from './sun-view';

const SHADER = 'bellSunDepth';
Effect.ShadersStore[`${SHADER}VertexShader`] = /* glsl */ `
precision highp float;
attribute vec3 position;
#ifdef INSTANCED
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
#endif
uniform mat4 world;
uniform mat4 sunMatrix;
#ifdef CUTOUT
attribute vec2 uv;
varying vec2 vUV;
#endif
void main() {
  vec4 at = vec4(position, 1.0);
#ifdef INSTANCED
  at = mat4(world0, world1, world2, world3) * at;
#endif
  gl_Position = sunMatrix * (world * at);
  // Things nearer to the sun than the box still cast: flatten them onto its near side.
  gl_Position.z = max(gl_Position.z, -1.0);
#ifdef CUTOUT
  vUV = uv;
#endif
}`;
Effect.ShadersStore[`${SHADER}FragmentShader`] = /* glsl */ `
precision highp float;
#ifdef CUTOUT
uniform sampler2D leafTex;
varying vec2 vUV;
#endif
void main() {
#ifdef CUTOUT
  if (texture2D(leafTex, vUV).a < 0.35) discard;
#endif
  gl_FragColor = vec4(1.0);
}`;

/** Slope-scaled depth offset of the casters, the GL polygon offset pair. */
const DEPTH_OFFSET_FACTOR = 1.5;
const DEPTH_OFFSET_UNITS = 2;
/** Triangles of a new map drawn per frame: a street is about half a million. */
const TRIANGLES_PER_FRAME = 130_000;

/** What a surface shader needs to read the map. */
export interface SunMapState {
  view: SunView;
  texture: ThinTexture;
  /** Reach around the centre, m; 0 until the first map is drawn. */
  radiusM: number;
  mapSize: number;
  /** Given up: only shaders not yet compiled without the map still read it. */
  retired: boolean;
}

const states = new WeakMap<Scene, SunMapState>();
export const sunMapState = (scene: Scene): SunMapState | undefined => states.get(scene);

export interface SunMap {
  /**
   * Starts a map of the casters around `centre` (a point on the ground) as the sun sees them;
   * `growth` stretches the reach of the map.
   */
  begin(centre: Vec3, toSun: Vec3, growth: number): void;
  /** Draws a part of the started map; the finished one replaces the map in use. */
  advance(): void;
  /** A map was started and is not finished yet. */
  busy(): boolean;
  /** The shaders of the pass are compiled; before that a drawn map would stay empty. */
  ready(): boolean;
  /** Other casters stand in the box now than those on the map. */
  outdated(): boolean;
  /** No new shader is to read the map; the present ones keep it until `dispose`. */
  retire(): void;
  dispose(): void;
}

/** Weight of a changed index buffer in the signature: no sum of instance counts makes up for it. */
const REVISION_STEP = 2 ** 32;

/**
 * Changes when a caster comes, goes, gets its leaf picture or another number of instances, or when
 * triangles were taken out of a tile or put back.
 */
export const signatureOf = (scene: Scene, casters: readonly Mesh[]): number =>
  casters.reduce(
    (sum, mesh) => sum + mesh.uniqueId * (cutoutTexture(mesh) ? 3 : 1) + mesh.thinInstanceCount,
    casters.length + casterRevision(scene) * REVISION_STEP,
  );

const trianglesOf = (mesh: Mesh): number =>
  (mesh.getTotalIndices() / 3) * (mesh.hasThinInstances ? mesh.thinInstanceCount : 1);

interface Sheet {
  target: RenderTargetWrapper;
  texture: ThinTexture;
  view: SunView;
}

function createSheet(scene: Scene, size: SunViewSize): Sheet {
  const engine = scene.getEngine();
  const target: RenderTargetWrapper = engine.createRenderTargetTexture(size.mapSize, {
    generateDepthBuffer: true,
    generateMipMaps: false,
    format: Constants.TEXTUREFORMAT_R,
    type: Constants.TEXTURETYPE_UNSIGNED_BYTE,
    samplingMode: Constants.TEXTURE_NEAREST_SAMPLINGMODE,
  });
  // A comparison sampler: the GPU blends four depth tests in one fetch.
  const depth = target.createDepthStencilTexture(
    Constants.LEQUAL,
    true,
    false,
    1,
    Constants.TEXTUREFORMAT_DEPTH24,
  );
  const texture = new ThinTexture(depth);
  texture.anisotropicFilteringLevel = 1;
  return { target, texture, view: createSunView() };
}

export function createSunMap(scene: Scene, size: SunViewSize): SunMap {
  const engine = scene.getEngine();
  let shown = createSheet(scene, size);
  let spare = createSheet(scene, size);
  const reach: SunViewSize = { ...size };
  const { view, texture } = shown;
  const state: SunMapState = { view, texture, radiusM: 0, mapSize: size.mapSize, retired: false };
  states.set(scene, state);

  const effects = [0, 1, 2, 3].map(kind => {
    const cutout = (kind & 1) !== 0;
    const instanced = (kind & 2) !== 0;
    const attributes = ['position'];
    if (cutout) attributes.push('uv');
    if (instanced) attributes.push('world0', 'world1', 'world2', 'world3');
    const defines = `${cutout ? '#define CUTOUT\n' : ''}${instanced ? '#define INSTANCED\n' : ''}`;
    return engine.createEffect(
      SHADER,
      attributes,
      ['world', 'sunMatrix'],
      cutout ? ['leafTex'] : [],
      defines,
    );
  });
  const casters: Mesh[] = [];
  const present: Mesh[] = [];
  let drawnSignature = 0;
  /** Next caster of the started map; -1 without one. */
  let next = -1;

  const draw = (mesh: Mesh): void => {
    const leaf = cutoutTexture(mesh);
    const effect = effects[(leaf ? 1 : 0) | (mesh.hasThinInstances ? 2 : 0)]!;
    engine.enableEffect(effect);
    effect.setMatrices('sunMatrix', spare.view.matrix);
    effect.setMatrix('world', mesh.getWorldMatrix());
    if (leaf) effect.setTexture('leafTex', leaf);
    for (const subMesh of mesh.subMeshes) {
      if (mesh.hasThinInstances)
        mesh._renderWithThinInstances(subMesh, Constants.MATERIAL_TriangleFillMode, effect, engine);
      else {
        mesh._bind(subMesh, effect, Constants.MATERIAL_TriangleFillMode, false);
        mesh._draw(subMesh, Constants.MATERIAL_TriangleFillMode);
      }
    }
  };

  return {
    ready: () => effects.every(effect => effect.isReady()),
    outdated: () =>
      signatureOf(scene, selectSunCasters(scene, state.view, present)) !== drawnSignature,
    busy: () => next >= 0,
    begin(centre, toSun, growth) {
      reach.radiusM = size.radiusM * growth;
      aimSunView(spare.view, centre, toSun, reach);
      drawnSignature = signatureOf(scene, selectSunCasters(scene, spare.view, casters));
      next = 0;
    },
    advance() {
      if (next < 0) return;
      engine.bindFramebuffer(spare.target, 0, undefined, undefined, true);
      engine.setState(false, DEPTH_OFFSET_FACTOR, true, false, true, undefined, DEPTH_OFFSET_UNITS);
      engine.setDepthBuffer(true);
      engine.setDepthWrite(true);
      engine.setAlphaMode(Constants.ALPHA_DISABLE);
      if (next === 0) engine.clear(null, false, true);
      // The very first map is wanted at once: until then the coarse shadows show.
      let budget = state.radiusM > 0 ? TRIANGLES_PER_FRAME : Infinity;
      for (; next < casters.length && budget > 0; next++) {
        const mesh = casters[next]!;
        // A tile may leave while its map is being drawn.
        if (mesh.isDisposed()) continue;
        draw(mesh);
        budget -= trianglesOf(mesh);
      }
      engine.setState(true, 0, true, false, true, undefined, 0);
      engine.unBindFramebuffer(spare.target);
      scene.resetCachedMaterial();
      if (next < casters.length) return;
      next = -1;
      [shown, spare] = [spare, shown];
      state.view = shown.view;
      state.texture = shown.texture;
      state.radiusM = reach.radiusM;
    },
    retire() {
      state.retired = true;
    },
    dispose() {
      if (states.get(scene) === state) states.delete(scene);
      shown.target.dispose();
      spare.target.dispose();
    },
  };
}
