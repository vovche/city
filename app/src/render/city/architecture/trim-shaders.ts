import { FRAME_GLSL } from '../../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, SKY_GLSL } from '../../light/light-glsl';
import { LAYER_IDS } from '../../layer-families';

export const TRIM_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec3 aOffset;
layout(location=2) in vec3 aNormal;
layout(location=3) in vec3 aPaint;
layout(location=4) in vec4 aCentre;
layout(location=5) in vec4 aSpan;
${FRAME_GLSL}
#ifndef DEPTH_ONLY
${SKY_GLSL}
out vec3 vPlace, vNormal, vPaint, vSky;
#endif

void main(){
  vec2 axis = aSpan.xy;
  vec2 face = vec2(-axis.y,axis.x);
  float cell = aCentre.w;
  vec3 offset = aOffset;
  // A low threshold on doors. Newer apartment windows have a narrower reveal.
  if(cell>=25.0 && cell<=28.0 && aCorner.y==0.0) offset.y *= 0.45;
  if(cell==20.0 || cell==21.0 || cell==61.0)offset.xy*=0.63;
  vec2 span = aCorner * aSpan.zw + offset.xy;
  vec3 p = aCentre.xyz-uEye.xyz;
  p.xz += span.x * axis + offset.z * face;
  p.y += span.y;
  gl_Position=uViewProjection*vec4(p,1.0);
  if(((int(uUp.w)>>${LAYER_IDS.indexOf('buildings')})&1)==1)gl_Position=vec4(2.0,2.0,2.0,1.0);
#ifndef DEPTH_ONLY
  vec3 n;
  n.xz=aNormal.x*axis+aNormal.z*face;
  n.y=aNormal.y;
  vPlace=p;
  vNormal=n;
  vPaint=aPaint;
  vSky=ambientLight(n);
#endif
}
`;

export const TRIM_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vPlace,vNormal,vPaint,vSky;
out vec4 colour;
${FRAME_GLSL}
${LIGHT_SAMPLERS_GLSL}
${SKY_GLSL}
${LIGHT_GLSL}
void main(){
  vec3 n=normalize(vNormal);
  Site site=siteAt(vPlace+uEye.xyz,n);
  float rain=uHalo.w;
  vec3 light=litSurface(vPaint*(1.0-0.18*rain),0.72-0.32*rain,vec3(0.04),vPlace,n,vSky,site,1.0);
  colour=vec4(display(throughAir(light,vPlace)),1.0);
}
`;
