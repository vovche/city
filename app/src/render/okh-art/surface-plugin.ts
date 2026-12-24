import { CITY_SURFACE_PLUGIN } from './names';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { bindCityAtlas } from './atlas-plugin';
import { citySurface, type Surface, TONE_LIGHT } from './surfaces';
import { cityArt } from './textures';

const AXIS = 'bellSleeperAxis';
const ROAD_BLUR_MIPS = 3.5;
/** The grade of medium and high lifts greys: asphalt is painted darker there, or it looks like concrete. */
const GRADED_ASPHALT = 0.82;
const bindings = new WeakMap<StandardMaterial, string>();

export function surfaceName(material: StandardMaterial) {
  return bindings.get(material);
}

/** One shared sampler per material. Even ZP ground (2), CSM (2), diffuse,
 * lightmap, bump and both heightfields leave room on WebGL2 (16). */
export function bindCitySurface(material: StandardMaterial, name = material.name) {
  const scene = material.getScene();
  const art = cityArt(scene);
  if (!art || bindings.has(material)) return;
  // Authored atlases keep their painting and alpha; they only gain close-up grain.
  if (bindCityAtlas(material, name, art)) return void bindings.set(material, name);
  const role = citySurface(name);
  if (!role || material.alpha < 1 || material.useAlphaFromDiffuseTexture) return;
  const metres = art.catalog.textures[role.key]?.metres;
  if (!metres) return;
  bindings.set(material, name);
  const plugin = new SurfacePlugin(material, role, metres);
  const release = art.watch(role.key, texture => (plugin.texture = texture));
  material.onDisposeObservable.addOnce(release);
}

// The sleeper export has two unwrapped triangles per plank with independent
// vertices per plank. Its short edge gives an unambiguous transverse direction,
// even if indexing/triangle order changes under mesh optimization.
export function addSleeperAxes(mesh: AbstractMesh) {
  if (!(mesh instanceof Mesh) || mesh.isVerticesDataPresent(AXIS)) return;
  const points = mesh.getVerticesData('position'),
    indices = mesh.getIndices();
  if (!points || !indices) return;
  const axes = new Float32Array(mesh.getTotalVertices() * 2);
  const world = mesh.computeWorldMatrix(true);
  const point = (i: number) =>
    Vector3.TransformCoordinates(Vector3.FromArray(points, i * 3), world);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]!,
      b = indices[i + 1]!,
      c = indices[i + 2]!;
    const x = point(a),
      y = point(b),
      z = point(c);
    const edges = [x.subtract(y), y.subtract(z), z.subtract(x)];
    const side = edges.reduce((v, w) => (v.lengthSquared() < w.lengthSquared() ? v : w));
    // Both triangles must use the same direction, including at cardinal headings.
    const sign = (Math.abs(side.x) > Math.abs(side.z) ? side.x : side.z) < 0 ? -1 : 1;
    side.normalize().scaleInPlace(sign);
    for (const j of [a, b, c]) {
      axes[2 * j] = side.x;
      axes[2 * j + 1] = side.z;
    }
  }
  mesh.setVerticesData(AXIS, axes, false, 2);
}

class SurfacePlugin extends MaterialPluginBase {
  texture?: Texture;
  constructor(
    material: StandardMaterial,
    private role: Surface,
    private metres: number,
  ) {
    // Before roof seams (212), room windows (210), ZP and ground modulation.
    super(material, CITY_SURFACE_PLUGIN, 205, { BELL_CITY_SURFACE: false, BELL_SLEEPER: false });
    this.registerForExtraEvents = true;
    this.doNotSerialize = true;
    this._enable(true);
  }
  override getClassName() {
    return 'BellCitySurfacePlugin';
  }
  override prepareDefines(defines: Record<string, unknown>, _scene: Scene, mesh: AbstractMesh) {
    defines.BELL_CITY_SURFACE = true;
    defines.BELL_SLEEPER = this.role.projection === 'sleeper' && mesh.isVerticesDataPresent(AXIS);
  }
  override getAttributes(attributes: string[], _scene: Scene, mesh: AbstractMesh) {
    if (this.role.projection === 'sleeper' && mesh.isVerticesDataPresent(AXIS))
      attributes.push(AXIS);
  }
  override getSamplers(samplers: string[]) {
    samplers.push('bellCityTile');
  }
  override getUniforms() {
    return {
      ubo: [
        { name: 'bellSurfaceInfo', size: 4, type: 'vec4' },
        { name: 'bellSurfaceTone', size: 4, type: 'vec4' },
      ],
      fragment: 'uniform vec4 bellSurfaceInfo;\nuniform vec4 bellSurfaceTone;',
    };
  }
  override hardBindForSubMesh(ubo: UniformBuffer, scene: Scene) {
    const { projection, albedo, detile, flatBase, tone } = this.role;
    const mode = projection === 'ground' ? 0 : projection === 'slate' ? 2 : 1;
    const graded = scene.imageProcessingConfiguration.toneMappingEnabled;
    const lift = flatBase && graded ? GRADED_ASPHALT : 1;
    ubo.updateFloat4(
      'bellSurfaceTone',
      (tone?.[0] ?? 0) * lift,
      (tone?.[1] ?? 0) * lift,
      (tone?.[2] ?? 0) * lift,
      tone ? 1 : 0,
    );
    ubo.setTexture('bellCityTile', this.texture ?? null);
    ubo.updateFloat4(
      'bellSurfaceInfo',
      this.texture ? this.metres : 0,
      albedo,
      mode,
      (detile ? 1 : 0) + (flatBase ? 2 : 0),
    );
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'vertex')
      return {
        CUSTOM_VERTEX_DEFINITIONS: `
#ifdef BELL_SLEEPER
attribute vec2 bellSleeperAxis;
varying vec2 vBellSleeperAxis;
#endif`,
        CUSTOM_VERTEX_MAIN_BEGIN: `
#ifdef BELL_SLEEPER
vBellSleeperAxis = bellSleeperAxis;
#endif`,
      };
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef BELL_CITY_SURFACE
uniform sampler2D bellCityTile;
#ifdef BELL_SLEEPER
varying vec2 vBellSleeperAxis;
#endif
#endif`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
#ifdef BELL_CITY_SURFACE
if (bellSurfaceTone.a > 0.0) {
  // Holds while the texture is still loading: lawns must not flash beige.
  baseColor.rgb = bellSurfaceTone.rgb;
  diffuseColor = vec3(${TONE_LIGHT.toFixed(2)});
}
if (bellSurfaceInfo.x > 0.0) {
  vec2 coords = vPositionW.xz;
#ifdef BELL_SLEEPER
  vec2 across = normalize(vBellSleeperAxis);
  coords = vec2(dot(coords, across), dot(coords, vec2(-across.y, across.x)));
#else
  // The first axis runs along a wall or eave. The second follows height
  // or pitch. A horizontal face keeps a stable world-space frame.
  if (bellSurfaceInfo.z > 0.5 && dot(normalW.xz, normalW.xz) > 0.001) {
    vec3 tangent = normalize(vec3(normalW.z, 0.0, -normalW.x));
    coords = vec2(dot(vPositionW,tangent),dot(vPositionW,cross(normalW,tangent)));
  }
#ifdef DIFFUSE
  // build_data.add_roof_quad divides metres by the old 1.16 x 1 m sheet.
  if (bellSurfaceInfo.z > 1.5) coords = vDiffuseUV * vec2(1.16, 1.0);
#endif
#endif
  vec2 tileUV = coords / bellSurfaceInfo.x;
  vec3 tile = texture2D(bellCityTile,tileUV).rgb;
  vec2 otherUV = tileUV.yx+vec2(0.37,0.61);
  float blend = 0.0;
  if (mod(bellSurfaceInfo.w, 2.0) > 0.5) {
    // Two crossed triangle waves (about 8 and 11 m): soft patches without trig.
    vec2 wave = abs(fract(vec2(dot(coords,vec2(0.113,0.071)), dot(coords,vec2(-0.047,0.083))))*2.0-1.0);
    blend = smoothstep(0.1, 0.9, 0.5*(wave.x+wave.y));
    tile = mix(tile,texture2D(bellCityTile,otherUV).rgb,blend);
  }
#ifdef DIFFUSE
  // The old 4 m road tile shows as stripes under local tone: keep only its mean.
  if (bellSurfaceInfo.w > 1.5 && bellSurfaceTone.a <= 0.0) {
    baseColor.rgb = texture2D(diffuseSampler,vDiffuseUV,12.0).rgb * vDiffuseInfos.y;
#if defined(VERTEXCOLOR) || defined(INSTANCESCOLOR) && defined(INSTANCES)
    baseColor.rgb *= vColor.rgb;
#endif
  }
#endif
  vec3 detail = vec3(1.0);
  if (bellSurfaceInfo.y < 0.5) {
    vec3 average;
    if (bellSurfaceInfo.w > 1.5) {
      // Road tiles have half-metre stains that read as camouflage from a car. Dividing by the
      // neighbourhood (${ROAD_BLUR_MIPS} mips up) leaves the aggregate.
      average = mix(texture2D(bellCityTile,tileUV,${ROAD_BLUR_MIPS.toFixed(1)}).rgb,
        texture2D(bellCityTile,otherUV,${ROAD_BLUR_MIPS.toFixed(1)}).rgb,blend);
    } else average = texture2D(bellCityTile,tileUV,12.0).rgb;
    detail = clamp(tile / max(average, vec3(0.06)),vec3(0.55),vec3(1.55));
  }
  if (bellSurfaceInfo.y > 0.0) {
    // Raw sRGB like classic. Batch tint already lives in baseColor, ordinary
    // tint in diffuseColor. Combine once before replacing the base albedo.
    baseColor.rgb = mix(baseColor.rgb * diffuseColor * detail, tile, bellSurfaceInfo.y);
    diffuseColor = vec3(1.0);
  } else {
    // Grain only. diffuseColor must stay: lighting clamps light * diffuseColor,
    // so folding a dark tint into baseColor darkens it under daylight above 1.
    baseColor.rgb *= detail;
  }
}
#endif`,
    };
  }
}
