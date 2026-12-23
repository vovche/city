import type { Matrix } from '@babylonjs/core/Maths/math.vector';

/** Per-instance attribute: shutter colour (linear RGB) and roof tone (-1..1). */
export const HOUSE_STYLE = 'houseStyle';
export type HouseSurface = 'accent' | 'sill' | 'roof';

const SURFACES: Record<string, HouseSurface> = {
  blue: 'accent',
  joint: 'accent',
  sill: 'sill',
  roof: 'roof',
};
export const houseSurface = (material: string) => SURFACES[material];

// Linear RGB. Terracotta (#A65E46, the original trim) is the majority shutter colour.
const TERRACOTTA = [0.381, 0.112, 0.061];
const SHUTTERS = [
  TERRACOTTA,
  TERRACOTTA,
  TERRACOTTA,
  TERRACOTTA,
  TERRACOTTA,
  TERRACOTTA,
  [0.093, 0.175, 0.275], // muted blue
  [0.093, 0.175, 0.275],
  [0.11, 0.202, 0.122], // muted green
  [0.11, 0.202, 0.122],
];
const ROOF_TONES = 5;

/** Integer hash of the house position in centimetres: independent of order, LOD and time. */
function hash(matrix: Matrix) {
  const x = Math.round(matrix.m[12]! * 100);
  const z = Math.round(matrix.m[14]! * 100);
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function houseStyles(matrices: readonly Matrix[]) {
  const data = new Float32Array(matrices.length * 4);
  matrices.forEach((matrix, i) => {
    const h = hash(matrix);
    data.set(SHUTTERS[h % SHUTTERS.length]!, i * 4);
    data[i * 4 + 3] = ((h >>> 8) % ROOF_TONES) / ((ROOF_TONES - 1) / 2) - 1;
  });
  return data;
}

// Shutters stand further off the wall (> 40.5 mm) than the trim and end below the cornice.
// Painted surfaces keep their grain as luma relative to the atlas mean.
export const HOUSE_GLSL = /* glsl */ `
#ifdef STYLED
  const vec3 LUMA=vec3(.2126,.7152,.0722);
  #ifdef ROOF
    albedo*=1.+style.w*vec3(.16,.09,.06);
  #else
    vec3 tint=vec3(.381,.112,.061);
    #ifndef SILL
      if(p.y<2.75 && max(abs(p.x)-5.,abs(p.z)-4.)>.0405) tint=style.rgb;
    #endif
    #ifdef PAINT
      float grain=dot(albedo,LUMA)/.132;
      // Original trim detail: dentils under the eave, checks on the corner pilasters.
      // s runs left to right along the wall as seen from outside; span is its half length.
      float s=dot(p.xz,vec2(n.z,-n.x)), span=abs(n.z)>.5?5.:4.;
      float upright=step(abs(n.y),.5), ds=max(fwidth(s),1e-4), dy=max(fwidth(p.y),1e-4);
      // Box-filtered stripes that settle to their mean once a period nears a pixel.
      float t=(s+span)/.2, dt=ds/.2;
      float tooth=mix(clamp(.5-(abs(fract(t)-.5)-.25)/dt,0.,1.),.5,clamp(dt*2.-.5,0.,1.));
      tooth*=clamp(.5-(abs(p.y-3.31)-.06)/dy,0.,1.);
      float r=(p.y-.55)/.308, dr=dy/.308;
      float check=mix(clamp(.5-(abs(fract(r)-.23)-.23)/dr,0.,1.),.46,clamp(dr*2.-.5,0.,1.));
      // Dark half: inner on the left pilaster, outer on the right one.
      check*=max(clamp(.5+(s-span+.27)/ds,0.,1.),
        clamp(.5+(s+span-.27)/ds,0.,1.)*clamp(.5-(s+span-.54)/ds,0.,1.));
      check*=step(p.y,3.095)*step(span-.55,abs(s));
      // The baked eave shadow leaves the frieze too dark: lift its albedo slightly.
      float trim=(1.+.18*step(3.095,p.y))*(1.-upright*(.45*tooth+.32*check));
    #else
      float grain=dot(base,LUMA)/.158;
    #endif
    albedo=tint*clamp(grain,.5,1.4);
    #if defined(PAINT) && !defined(SILL)
      albedo*=trim;
    #endif
  #endif
#endif
`;
