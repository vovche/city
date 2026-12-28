// GLSL of the school look; see school-materials.ts. Distances and heights are school-local metres.
import { SCHOOL_BUILDINGS } from './school-layout';

export const VERTEX = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
#if defined(DIFFUSE) || defined(BUMP)
attribute vec2 uv;
varying vec2 vUv;
#endif
#ifdef VCOLOR
attribute vec4 color;
varying vec3 vColour;
#endif
uniform mat4 world;
// Computed on the CPU: ten kilometres from the origin, world * viewProjection in 32 bits makes
// floors that lie millimetres apart fight.
uniform mat4 worldViewProjection;
uniform mat4 toSchool;
varying vec3 vLocal;
varying vec3 vNormal;
void main() {
  vec4 p = world * vec4(position, 1.0);
  vLocal = (toSchool * p).xyz;
  vNormal = mat3(toSchool) * mat3(world) * normal;
#if defined(DIFFUSE) || defined(BUMP)
  vUv = uv;
#endif
#ifdef VCOLOR
  vColour = pow(color.rgb, vec3(1.0 / 2.2));
#endif
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

export const FRAGMENT = /* glsl */ `
#ifdef BUMP
#extension GL_OES_standard_derivatives : enable
#endif
precision highp float;
varying vec3 vLocal;
varying vec3 vNormal;
#if defined(DIFFUSE) || defined(BUMP)
varying vec2 vUv;
#endif
#ifdef DIFFUSE
uniform sampler2D diffuseMap;
#endif
#ifdef BUMP
uniform sampler2D bumpMap;
#endif
#ifdef VCOLOR
varying vec3 vColour;
#endif
uniform sampler2D shadowMap;
uniform mat4 lightMatrix;
uniform float shadowTexel;
uniform vec3 sunDir;
uniform vec3 sunColour;
uniform vec3 skyColour;
uniform vec3 groundColour;
uniform vec3 indoorSun;
uniform vec3 indoorSky;
uniform vec3 indoorGround;
uniform vec3 colour;
uniform vec3 emissive;
uniform float alpha;
uniform vec3 cameraLocal;
uniform vec4 buildings[${SCHOOL_BUILDINGS.length}];
uniform float roofY;

float unpack(vec4 v) {
  return dot(v, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0));
}

/** 1 where the sun reaches p, filtered over 3x3 texels. */
float sunlit(vec3 p) {
  vec4 c = lightMatrix * vec4(p, 1.0);
  vec3 s = c.xyz / c.w * 0.5 + 0.5;
  if (s.x <= 0.0 || s.x >= 1.0 || s.y <= 0.0 || s.y >= 1.0 || s.z >= 1.0) return 1.0;
  float lit = 0.0;
  for (int x = -1; x <= 1; x++)
    for (int y = -1; y <= 1; y++)
      lit += step(s.z - 0.0006, unpack(texture2D(shadowMap, s.xy + vec2(x, y) * shadowTexel)));
  return lit / 9.0;
}

float indoors(vec3 p) {
  if (p.y < -0.2 || p.y > roofY) return 0.0;
  for (int i = 0; i < ${SCHOOL_BUILDINGS.length}; i++) {
    vec4 b = buildings[i];
    if (p.x > b.x + 0.2 && p.x < b.z - 0.2 && p.z > b.y + 0.2 && p.z < b.w - 0.2) return 1.0;
  }
  return 0.0;
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 view = cameraLocal - vLocal;
  if (dot(n, view) < 0.0) n = -n;
  vec3 flatNormal = n;
#ifdef BUMP
  vec3 dp1 = dFdx(vLocal), dp2 = dFdy(vLocal);
  vec2 du1 = dFdx(vUv), du2 = dFdy(vUv);
  vec3 p2 = cross(dp2, n), p1 = cross(n, dp1);
  vec3 t = p2 * du1.x + p1 * du2.x;
  vec3 b = p2 * du1.y + p1 * du2.y;
  float scale = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-12));
  vec3 m = texture2D(bumpMap, vUv).xyz * 2.0 - 1.0;
  n = normalize(mat3(t * scale, b * scale, n) * m);
#endif
  vec4 base = vec4(colour, alpha);
#ifdef DIFFUSE
  base *= texture2D(diffuseMap, vUv);
  if (base.a < 0.05) discard;
#endif
#ifdef VCOLOR
  base.rgb *= vColour;
#endif
  float inside = indoors(vLocal + flatNormal * 0.3);
  float up = n.y * 0.5 + 0.5;
  vec3 light = mix(mix(groundColour, skyColour, up), mix(indoorGround, indoorSky, up), inside);
  float ndl = max(dot(n, sunDir), 0.0);
  if (ndl > 0.0)
    light += mix(sunColour, indoorSun, inside) * ndl * sunlit(vLocal + flatNormal * 0.07);
  if (inside > 0.5) {
    // Ceiling lamps: a warm fill, and soft shade where walls meet the floor and the ceiling.
    light += vec3(0.13, 0.12, 0.09) * (0.6 + 0.4 * (1.0 - abs(n.y)));
    float storey = mod(vLocal.y + 0.02, 3.6);
    float wall = 1.0 - abs(flatNormal.y);
    float corner = mix(0.8, 1.0, smoothstep(0.0, 0.75, storey)) *
      mix(0.9, 1.0, smoothstep(0.0, 0.45, 3.5 - storey));
    light *= mix(1.0, corner, wall);
  }
  gl_FragColor = vec4(base.rgb * light + emissive, base.a);
}`;
