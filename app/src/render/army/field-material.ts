// Matte paint, dusty lower panels, deep glass and lamps share a single opaque
// draw. Coordinates stay on the vehicle through steering, roll and recoil.
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';

const DEFINE = 'BELL_FIELD_COAT';
const materials = new WeakMap<Scene, StandardMaterial>();
const VARYING = 'varying vec3 vFieldPosition;';
const FINISH = /*glsl*/ `
${VARYING}
float fieldGrain(vec3 p) {
  vec3 q = fract(p * vec3(0.1031,0.1030,0.0973));
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
// The blue-tinted glass and the olive panels have distinct pigments. Seals,
// trim and lights retain their own colours even at the edge of a painted panel.
vec3 fieldCoat(vec3 rgb, vec3 n, float wet, float snow, out float rough, out float mirror, out float glow) {
  vec3 localPos = vFieldPosition;
#ifndef LEAN
  // Limit high frequency flecks to closeups so silhouettes don't shimmer.
  float detail=1.0-smoothstep(0.008,0.045,length(fwidth(localPos)));
#endif
  rough=0.63;
  mirror=0.038;
  glow=max(0.0,max(rgb.r,rgb.b)-1.0)*2.65;
  if (glow>0.0) return rgb;
  bool pane=rgb.b>0.094 && rgb.b<0.44 && rgb.b>rgb.g*1.04 && rgb.b>rgb.r*1.28;
  if (pane) {
    mirror=0.112;
    rough=0.092;
    return rgb*0.68;
  }
  bool paint=rgb.g>rgb.r*1.045 && rgb.g>rgb.b*1.1 && rgb.g>0.12 && rgb.b>0.08;
  float dust=0.0;
  if(paint) {
    vec3 paintPos=floor(localPos*vec3(7.0,12.0,7.0));
    // Irregular clusters of digital camouflage. The lower faces collect dust.
    float broad=fieldGrain(floor(paintPos*0.33333));
    float pixel=fieldGrain(paintPos);
    float band=mix(broad,pixel,0.28);
    vec3 plain=rgb*vec3(1.23,1.22,1.20);
    rgb=mix(plain,vec3(0.146,0.176,0.16),1.0-step(0.255,band));
    rgb=mix(rgb,vec3(0.441,0.437,0.31),step(0.83,band));
    dust=0.38*(1.0-smoothstep(0.72,1.57,localPos.y));
  } else if (rgb.r>0.15 && abs(rgb.r-rgb.b)<0.036) {
    rough=0.35;
    mirror=0.144;
  } else if (rgb.g<0.145 && rgb.r<0.155 && rgb.b<0.145) {
    rough=0.85;
    dust=0.27*smoothstep(0.023,0.096,rgb.r);
  }
  float grain=0.5;
#ifndef LEAN
  if (dust>0.0 || paint) {
    grain=mix(0.5,fieldGrain(floor(localPos*vec3(189.0,231.0,202.0))),detail);
    rgb*=0.88+grain*0.24;
  }
#endif
  rgb=mix(rgb,vec3(0.35,0.295,0.213),dust*(0.6+grain*0.8)*(1.0-wet));
  rgb*=1.0-0.18*wet;
  rough=mix(rough,rough*0.5,wet);
  float settled=snow*smoothstep(0.86,0.97,n.y)*smoothstep(0.3,0.83,grain+0.27);
  return mix(rgb,vec3(0.82,0.84,0.87),settled);
}
`;

class FieldCoat extends MaterialPluginBase {
  constructor(material: StandardMaterial) {
    super(material, 'BellFieldCoat', 172, { [DEFINE]: false });
    this._enable(true);
  }
  override getClassName() {
    return 'FieldCoat';
  }
  override prepareDefines(defines: Record<string, unknown>) {
    defines[DEFINE] = true;
  }
  override getCustomCode(type: string): Record<string, string> | null {
    if (type === 'vertex')
      return {
        CUSTOM_VERTEX_DEFINITIONS: VARYING,
        CUSTOM_VERTEX_MAIN_BEGIN: 'vFieldPosition = position;',
      };
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: FINISH,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
#ifndef BELL_PAGE_LIGHT
      {
        float coatRough,coatMirror,coatGlow;
        vec3 pigment=fieldCoat(baseColor.rgb,normalW,0.0,0.0,coatRough,coatMirror,coatGlow);
        color.rgb*=pigment/max(baseColor.rgb,vec3(0.006));
        float angle=max(dot(normalW,viewDirectionW),0.0);
        float sky=smoothstep(-0.2,0.4,reflect(-viewDirectionW,normalW).y);
        vec3 tinted=mix(vec3(0.18,0.22,0.22),vec3(0.7,0.86,1.0),sky);
        color.rgb+=tinted*coatMirror*(1.0+2.6*pow(1.0-angle,4.0))*(1.0-coatRough);
      }
#endif
`,
    };
  }
}

export function fieldMaterial(scene: Scene) {
  let material = materials.get(scene);
  if (!material) {
    material = new StandardMaterial('army/field', scene);
    material.diffuseColor = Color3.White();
    material.emissiveColor = new Color3(0.118, 0.118, 0.118);
    material.specularColor = new Color3(0.098, 0.098, 0.098);
    material.backFaceCulling = false;
    new FieldCoat(material);
    materials.set(scene, material);
  }
  return material;
}
