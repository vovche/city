import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { Quality } from '../quality-levels';
import type { ArtCatalog, ArtEntry } from './catalog';
import type { CityArt } from './textures';

/**
 * Plinth aging on house LOD0 concrete: rain splash and salt efflorescence, at most one of each
 * per outer wall face, blended into the albedo so that the bake still lights it.
 */
export const WEATHER_KEYS = { splash: 'atlas-rain-splash/0', bloom: 'atlas-plinth-bloom/0' };
type Kind = keyof typeof WEATHER_KEYS;
const KINDS = Object.keys(WEATHER_KEYS) as Kind[];

/** Equal to the house LOD0 limits of selectLod, so that the patches are gone before the switch. */
export const WEATHER_FAR_M: Record<Quality, number> = { low: 18, medium: 32, high: 50, film: 125 };

// House pilot geometry: outer plinth planes and patch centres along them (metres, building space).
// The front face keeps left of x = -2.48 and right of x = -0.92 for the steps.
export const WEATHER_FACES = [
  { axis: 'z', plane: 4, splash: 2.4, bloom: -3.6 },
  { axis: 'z', plane: -4, splash: -2.6, bloom: 2.2 },
  { axis: 'x', plane: 5, splash: 1.6, bloom: -2 },
  { axis: 'x', plane: -5, splash: -1.5, bloom: 1.9 },
] as const;
export const WEATHER_JITTER_M = 0.3;
/** Nothing is painted above this height; the plinth trim starts at 0.55. */
const TOP_M = 0.54;
/** Bloom is drawn smaller than authored, to fit the plinth uncut. */
const SCALE = { splash: 1, bloom: 0.65 };
/** Height of the catalog pivot (the foot of the stain). */
const BASE_M = { splash: 0, bloom: 0.02 };
const STRENGTH = { splash: 0.42, bloom: 0.3 };

/** Half width of the whole card and the highest painted point. */
export function weatherExtent(entry: ArtEntry, kind: Kind) {
  const metres = entry.metres! * SCALE[kind];
  const [u, v] = entry.pivotUV!;
  return { half: metres * Math.max(u, 1 - u), top: Math.min(TOP_M, BASE_M[kind] + v * metres) };
}

export function hasWeather(catalog: ArtCatalog | undefined) {
  return KINDS.every(kind => {
    const entry = catalog?.textures[WEATHER_KEYS[kind]];
    return !!entry?.metres && !!entry.pivotUV;
  });
}

/**
 * Binds transparent placeholders first: the files are optional and never delay the building.
 * Returns the release of the watches and placeholders, and the per quality update.
 */
export function createWeather(scene: Scene, art: CityArt, mat: ShaderMaterial) {
  const release: (() => void)[] = [];
  for (const kind of KINDS) {
    const entry = art.catalog.textures[WEATHER_KEYS[kind]]!;
    const sampler = kind + 'Decal';
    const empty = RawTexture.CreateRGBATexture(
      new Uint8Array(4),
      1,
      1,
      scene,
      false,
      false,
      Constants.TEXTURE_NEAREST_SAMPLINGMODE,
    );
    mat.setTexture(sampler, empty);
    mat.setVector3(kind + 'Card', new Vector3(entry.metres! * SCALE[kind], ...entry.pivotUV!));
    const stop = art.watch(WEATHER_KEYS[kind], texture => mat.setTexture(sampler, texture));
    release.push(() => {
      stop();
      empty.dispose();
    });
  }
  let quality: Quality | undefined;
  function update() {
    if (quality === art.quality) return;
    quality = art.quality;
    mat.setFloat('weatherFar', WEATHER_FAR_M[quality]);
  }
  update();
  return { update, dispose: () => release.forEach(stop => stop()) };
}

export const WEATHER_UNIFORMS = ['splashCard', 'bloomCard', 'weatherFar'];
export const WEATHER_SAMPLERS = KINDS.map(kind => kind + 'Decal');

const float = (n: number) => n.toFixed(3);

export const WEATHER_VERTEX_DECLARATIONS = /* glsl */ `
#ifdef WEATHER
uniform float weatherFar;
varying vec3 weather;
#endif
`;
// Seed from the house position: stable across sessions, order and LOD changes.
export const WEATHER_VERTEX = /* glsl */ `
  #ifdef WEATHER
    vec2 at=floor(model[3].xz*10.+.5);
    vec3 h=fract(at.xyx*.1031);
    h+=dot(h,h.yzx+33.33);
    weather=vec3(fract((h.x+h.y)*h.z),0.,
      1.-smoothstep(.65*weatherFar,.95*weatherFar,distance(cameraPosition,model[3].xyz)));
  #endif
`;

const faces = WEATHER_FACES.map((face, i) => {
  const along = face.axis === 'x' ? 'p.z' : 'p.x';
  const across = face.axis;
  return `    if(abs(n.${across})>.9 && abs(p.${across}-(${float(face.plane)}))<.005){
      face=${float(i + 1)}; along=${along}; centre=vec2(${float(face.splash)},${float(face.bloom)});
    }`;
}).join('\n');

function patch(kind: Kind, index: number) {
  const centre = 'centre.' + 'xy'[index]!;
  return `    {
      float r=fract(sin(weather.x*91.7+face*${float(17.13 + index * 5.71)})*437.58);
      float d=along-${centre}-(fract(r*13.7)-.5)*${float(2 * WEATHER_JITTER_M)};
      vec2 q=vec2(${kind}Card.y+(fract(r*29.3)<.5?-d:d)/${kind}Card.x,
        ${kind}Card.z-(p.y-${float(BASE_M[kind])})/${kind}Card.x);
      vec4 stain=texture2D(${kind}Decal,q);
      float inside=step(abs(q.x-.5),.5)*step(abs(q.y-.5),.5);
      float amount=stain.a*inside*step(.5,r)*cover*${float(STRENGTH[kind])};
      vec3 tone=mix(stain.rgb/12.92,pow((stain.rgb+.055)/1.055,vec3(2.4)),
        step(vec3(.04045),stain.rgb));
      albedo=mix(albedo,tone,amount);
    }`;
}

// Both lookups run for every fragment of this material, so that the mip level stays defined.
export const WEATHER_FRAGMENT = /* glsl */ `
#ifdef WEATHER
  {
    float face=0., along=0.;
    vec2 centre=vec2(0.);
${faces}
    float cover=step(.5,face)*weather.z*(1.-smoothstep(${float(TOP_M - 0.06)},${float(TOP_M)},p.y));
${KINDS.map(patch).join('\n')}
  }
#endif
`;
export const WEATHER_FRAGMENT_DECLARATIONS = /* glsl */ `
#ifdef WEATHER
uniform sampler2D splashDecal,bloomDecal;
uniform vec3 splashCard,bloomCard;
varying vec3 weather;
#endif
`;
