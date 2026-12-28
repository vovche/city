import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { webGL1Derivatives } from '../webgl1-fragment';
import type { ArtLod } from './catalog';
import { GRADE_DECLARATIONS, GRADE_FRAGMENT, sceneGrade } from './model-grade';
import { HOUSE_GLSL, HOUSE_STYLE, type HouseSurface } from './house-style';
import {
  WEATHER_FRAGMENT,
  WEATHER_FRAGMENT_DECLARATIONS,
  WEATHER_SAMPLERS,
  WEATHER_UNIFORMS,
  WEATHER_VERTEX,
  WEATHER_VERTEX_DECLARATIONS,
} from './house-weather';

export type Mood = keyof ArtLod['lights'];

const SKY = {
  day: new Color3(0.57, 0.66, 0.76),
  dusk: new Color3(0.24, 0.23, 0.36),
  night: new Color3(0.065, 0.1, 0.2),
};

const vertexSource = /* glsl */ `
attribute vec3 position,normal;
attribute vec2 uv,uv2;
#ifdef INSTANCES
attribute vec4 world0,world1,world2,world3;
#endif
#ifdef STYLED
attribute vec4 houseStyle;
varying vec4 style;
#endif
uniform mat4 world,viewProjection;
uniform vec3 cameraPosition;
varying vec2 a,b;
varying vec3 p,n,eye;
${WEATHER_VERTEX_DECLARATIONS}void main(){
  mat4 model=world;
  #ifdef INSTANCES
    model=world*mat4(world0,world1,world2,world3);
  #endif
  vec4 w=model*vec4(position,1.);
  // Rigid transforms only. Keep the pilot window pattern in building space.
  eye=(cameraPosition-w.xyz)*mat3(model);
  p=position;
  n=normal;
  a=uv;
  b=uv2;
  #ifdef STYLED
    style=houseStyle;
  #endif
${WEATHER_VERTEX}  gl_Position=viewProjection*w;
}`;

const fragmentSource = /* glsl */ `
precision highp float;
uniform vec3 base,sky;
uniform float warmth;
uniform sampler2D paint,lightmap;
varying vec2 a,b;
varying vec3 p,n,eye;
#ifdef STYLED
varying vec4 style;
#endif
#ifdef FOG
uniform vec4 vFogInfos;
uniform vec3 vFogColor;
#endif
${WEATHER_FRAGMENT_DECLARATIONS}vec3 shaded(){
#ifdef GLAZING
      vec3 v=normalize(eye), N=normalize(n);
      vec3 ray=reflect(-v,N);
      float facing=abs(dot(v,N));
      float fresnel=.105+.895*pow(max(0.,1.-facing),5.);
      vec3 horizon=sky*vec3(1.38,1.29,1.14);
      vec3 reflected=mix(sky*vec3(.28,.29,.24),horizon,smoothstep(-.42,.06,ray.y));
      reflected=mix(reflected,sky*vec3(.37,.61,.88),smoothstep(.04,.76,ray.y));
      bool side=abs(N.x)>.5;
      float x=side?p.z:p.x;
      float wall=side?sign(p.x)*7.:sign(p.z)*13.;
  #ifdef HOUSE
      float bay=side?sign(x)*1.6:(p.z<0.?sign(x)*2.2:(x<2.?1.1:3.));
      vec3 back=p-.115*v/max(.3,facing);
      float u=(side?back.z:back.x)-bay;
      float cloth=smoothstep(.09,.19,abs(u)+.055*cos(4.*back.y));
      float fold=.7+.3*cos(47.*u);
      float lace=1.-smoothstep(.012,.036,abs(back.y-1.17-.015*cos(52.*u)));
      float veil=fold*(.17+.66*cloth)+.15*lace;
      vec3 inside=sky*(vec3(.018,.026,.035)+vec3(.19,.17,.14)*veil);
      float light=.54+.38*veil;
  #else
      float bay=side?floor(x/2.6+.5):p.z<0.?floor(x/2.2+.5):
        p.z>6.?floor((x-6.)/1.25+.5)+9.:
        x<0.?floor((x+3.8)/1.9+.5):floor((x-2.6)/3.9+.5)+2.;
      float transom=smoothstep(2.48,2.54,p.y);
      vec3 inside=sky*vec3(.024,.044,.055)*(1.-.68*transom);
      float light=.55-.46*transom;
  #endif
      float room=fract(sin(bay*17.31+wall*3.17)*873.21);
      inside+=vec3(1.,.52,.2)*warmth*light*smoothstep(.24,.85,room);
      return mix(inside,reflected,fresnel);
#else
  vec3 albedo=base;
  #ifdef PAINT
    // CityArt uploads raw sRGB bytes. UV1 and glTF baseColorFactor are linear.
    vec3 rgb=texture2D(paint,a).rgb;
    albedo=mix(rgb/12.92,pow((rgb+.055)/1.055,vec3(2.4)),step(vec3(.04045),rgb));
  #endif
${HOUSE_GLSL}${WEATHER_FRAGMENT}  return albedo*texture2D(lightmap,b).rgb;
#endif
}${GRADE_DECLARATIONS}void main(){
  vec3 c=max(shaded(),vec3(0.));
  c=mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));
  #ifdef FOG
    float d=length(eye), t=d*vFogInfos.w;
    float visibility=vFogInfos.x>2.5 ? 1.-smoothstep(vFogInfos.y,vFogInfos.z,d)
      : exp(vFogInfos.x>1.5 ? -t*t : -t);
    c=mix(vFogColor,c,visibility);
  #endif
${GRADE_FRAGMENT}  gl_FragColor=vec4(c,1.);
}`;

export function buildingMaterial(
  scene: Scene,
  name: string,
  base: Color3,
  paint: boolean,
  time: Mood,
  surface?: HouseSurface,
  weather = false,
) {
  const glass = name === 'glass' || name === 'landmark_glass';
  const defines: string[] = [];
  if (glass) defines.push('#define GLAZING');
  if (name === 'glass') defines.push('#define HOUSE');
  if (paint) defines.push('#define PAINT');
  if (surface) defines.push('#define STYLED', '#define ' + surface.toUpperCase());
  if (weather) defines.push('#define WEATHER');
  const mat = new ShaderMaterial(
    'hero/nb3/' + name,
    scene,
    { vertexSource, fragmentSource: webGL1Derivatives(scene.getEngine()) + fragmentSource },
    {
      attributes: ['position', 'normal', 'uv', 'uv2', ...(surface ? [HOUSE_STYLE] : [])],
      uniforms: [
        'world',
        'viewProjection',
        'cameraPosition',
        'base',
        'sky',
        'warmth',
        'grade',
        ...(weather ? WEATHER_UNIFORMS : []),
      ],
      samplers: [
        ...(glass ? [] : paint ? ['lightmap', 'paint'] : ['lightmap']),
        ...(weather ? WEATHER_SAMPLERS : []),
      ],
      defines,
    },
  );
  mat.backFaceCulling = false;
  mat.setVector3('grade', sceneGrade(scene));
  mat.setColor3('base', base);
  mat.setColor3('sky', SKY[time]);
  mat.setFloat('warmth', { day: 0.018, dusk: 0.54, night: 0.68 }[time]);
  return mat;
}
