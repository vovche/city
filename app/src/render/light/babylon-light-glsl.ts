// The end of every Babylon shader on pages: its colours become reflectances and stand in the light
// of light-glsl.ts, which also draws the town.
import { FRAME_GLSL } from './frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, SKY_GLSL } from './light-glsl';
import { CAR_LIGHT_GLSL } from './babylon-light-car';
import { SPARK_SHINE } from './page-light-state';

/** Set for every material the plugin lights; the other names pick the way it ends. */
export const PAGE_LIGHT_DEFINE = 'BELL_PAGE_LIGHT';
export const LIGHT_DEFINES = {
  car: 'BELL_CAR_PAINT',
  crowd: 'BELL_CROWD',
  dust: 'BELL_LIT_DUST',
  glow: 'BELL_LIT_GLOW',
  own: 'BELL_LIT_OWN',
  rough: 'BELL_LIT_ROUGH',
  f0: 'BELL_LIT_F0',
} as const;

/** A lamp of a signal shows its colour in full sun. */
const GLOW = 2.6;
/** Dust and smoke take light from all sides. */
const DUST_IN_SUN = 0.6;
/** Soot and rubber still send back a few percent. */
const BLACKEST = 0.012;

/** Frame, sky and light, for a shader that Babylon compiles. */
export const SHARED_LIGHT_GLSL = `${FRAME_GLSL}${LIGHT_SAMPLERS_GLSL}${SKY_GLSL}${LIGHT_GLSL}
/** Numbers of an sRGB picture -> reflectance. */
vec3 reflectance(vec3 srgb) {
  return max(pow(max(srgb, 0.0), vec3(2.2)), vec3(${BLACKEST}));
}
/**
 * The place of a thing that moves. It never asks the map beside itself, as walls do: a car by a
 * house would read the house.
 */
Site siteOf(vec3 P) { return siteAt(P, vec3(0.0, 1.0, 0.0)); }
`;

export const LIGHT_DEFINITIONS = `
#ifdef ${PAGE_LIGHT_DEFINE}
${SHARED_LIGHT_GLSL}
#ifdef ${LIGHT_DEFINES.car}
${CAR_LIGHT_GLSL}
#endif
#endif
`;

/** `target` is the colour the shader is about to write, `albedo` a linear reflectance. */
const solidEnd = (target: string, albedo: string, rough: string, glow: string): string => `
    ${target}.rgb = litSurface(${albedo}, ${rough}, vec3(float(${LIGHT_DEFINES.f0}) * 0.001),
      pageV, normalW, ambientLight(normalW), pageSite, 1.0) + ${glow};`;

const PLACE = `
    vec3 pageV = vPositionW - uEye.xyz;
    Site pageSite = siteOf(vPositionW);`;
const ROUGH = `float(${LIGHT_DEFINES.rough}) * 0.01`;

export const STANDARD_END = `
#ifdef ${PAGE_LIGHT_DEFINE}
  {${PLACE}
#if defined(${LIGHT_DEFINES.glow})
    color.rgb = pow(max(baseColor.rgb * (diffuseColor + emissiveColor), 0.0), vec3(2.2)) * ${GLOW.toFixed(1)};
#elif defined(${LIGHT_DEFINES.dust})
    vec3 dust = baseColor.rgb * emissiveColor;
    color.rgb = reflectance(dust) * (ambientLight(vec3(0.0, 1.0, 0.0)) * pageSite.open + uBounce.rgb * (1.0 - pageSite.open)
        + lampLight(vPositionW, vec3(0.0, 1.0, 0.0))
        + uSunLight.rgb * ${DUST_IN_SUN} * sunShare(pageV, vec3(0.0, 1.0, 0.0), pageSite));
    if (max(dust.r, max(dust.g, dust.b)) > 1.05)
      color.rgb = pow(dust / ${SPARK_SHINE.toFixed(1)}, vec3(2.2)) * ${GLOW.toFixed(1)};
#elif defined(${LIGHT_DEFINES.car})
    color.rgb = litCar(baseColor.rgb, pageV, normalW, pageSite);
    // Snow left on roofs and bonnets, thinner than on the ground.
    float capped = uSeason.x * smoothstep(0.82, 0.96, normalW.y) * smoothstep(0.25, 0.55, snowNoise(vPositionW.xz * 2.3));
    if (capped > 0.0)
      color.rgb = mix(color.rgb, litSurface(vec3(0.75, 0.77, 0.81), 0.9, vec3(0.04), pageV, normalW,
        ambientLight(normalW), pageSite, 1.0), capped);
#elif defined(BELL_FIELD_COAT)
    float fieldRough, fieldF0, fieldGlow;
    vec3 fieldColour = fieldCoat(baseColor.rgb * diffuseColor, normalW, uHalo.w, uSeason.x, fieldRough, fieldF0, fieldGlow);
    vec3 plate = reflectance(fieldColour);
    color.rgb = litSurface(plate, fieldRough, vec3(fieldF0), pageV, normalW, ambientLight(normalW), pageSite, 1.0)
      + plate * fieldGlow;
#elif defined(${LIGHT_DEFINES.crowd})
    // Folds of the cloth see less sky; light goes a little way under the skin.
    float fold = vBellCrowdColor.a;
    color.rgb = litSurface(reflectance(bellCrowdAlbedo), ${ROUGH}, vec3(float(${LIGHT_DEFINES.f0}) * 0.001),
      pageV, normalW, ambientLight(normalW), pageSite, mix(0.3, 1.0, fold * fold));
    // Lamps of a house the page light knows nothing of: black unless an interior sets it.
    color.rgb += reflectance(bellCrowdAlbedo) * emissiveColor;
#elif defined(${LIGHT_DEFINES.own})
    vec3 ownPlate = reflectance(baseColor.rgb * diffuseColor);${solidEnd('color', 'ownPlate', ROUGH, 'ownPlate * emissiveColor')}
#else${solidEnd('color', 'reflectance(baseColor.rgb * diffuseColor)', ROUGH, 'vec3(0.0)')}
#endif
    color.rgb = display(throughAir(color.rgb, pageV));
#ifdef PREMULTIPLYALPHA
    color.rgb *= color.a;
#endif
  }
#endif
`;

/** PBR materials keep linear colours already. */
export const PBR_END = `
#ifdef ${PAGE_LIGHT_DEFINE}
  {${PLACE}${solidEnd('finalColor', 'max(surfaceAlbedo, vec3(0.0))', 'roughness', 'finalEmissive')}
    finalColor.rgb = display(throughAir(finalColor.rgb, pageV));
#ifdef PREMULTIPLYALPHA
    finalColor.rgb *= finalColor.a;
#endif
  }
#endif
`;
