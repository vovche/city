// GLSL chunks of the window look (render/window-plugin.ts): interior-mapped rooms,
// white frames with sashes and reveals for the kit-atlas windows, and curtains,
// tulle, blinds and warm daytime-lit rooms chosen per window by a world-space hash.
// Kept apart from the Babylon plugin so both files stay small.
export interface WindowShaderOptions {
  define: string;
  nhaDefine: string;
  kitDefine: string;
  glassHeight: number;
  maxNormalY: number;
  kitCellStart: number;
  kitCellSize: number;
}

export function windowDefinitions(o: WindowShaderOptions): string {
  return /* glsl */ `
#ifdef ${o.nhaDefine}
uniform sampler2D bellNha;
vec4 bellNhaT; // normal.x, normal.y, height, AO of the atlas relief (set before the facade tint)
#endif
#ifdef ${o.define}
#ifdef BELL_ROOM_ATLAS
uniform sampler2D bellRoomAtlas;
#endif
float bellWinM;
vec2 bellWinUV;
float bellWinSlot;
float bellWinHash(vec2 p){
    vec3 p3 = fract(vec3(p.x, p.y, p.x) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
vec3 bellWinRoom(vec3 P, vec3 V, vec3 N, vec2 bay, float bound) {
  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N + vec3(1e-4, 0.0, 1e-4)));
  vec3 d = vec3(dot(V, T), V.y, -dot(V, N));
  d.z = max(d.z, 1e-3);
  vec3 size = vec3(2.4, 2.6, 3.6);
  vec2 uvw = vec2(dot(P, T) / size.x, P.y / size.y);
  vec2 cell = floor(uvw);
  vec2 f = mix(fract(uvw), bay, bound);
  vec3 p = vec3(f * size.xy, 0.0);
  vec3 tw = vec3(d.x > 0.0 ? (size.x - p.x) / d.x : -p.x / d.x,
                 d.y > 0.0 ? (size.y - p.y) / d.y : -p.y / d.y,
                 size.z / d.z);
  float t = min(min(tw.x, tw.y), tw.z);
  vec3 h = p + d * t;
  float r = bellWinHash(cell + 1.7);
  float r2 = bellWinHash(cell + 11.3);
  float r3 = bellWinHash(cell + 23.9);
  vec3 wall = mix(vec3(0.84, 0.76, 0.60), vec3(0.68, 0.78, 0.72), step(0.5, r));
  wall = mix(wall, vec3(0.78, 0.72, 0.80), step(0.82, r2));
  wall *= 0.86 + 0.22 * r3;
  vec3 col;
  if (t == tw.z) {
    col = wall;
    float low = h.y / size.y;
    col *= mix(0.70, 1.0, smoothstep(0.20, 0.45, low));
    float furn = step(low, 0.34) * step(0.34, r3) * step(0.32, h.x / size.x) * step(h.x / size.x, 0.76);
    col = mix(col, vec3(0.36, 0.26, 0.18), furn * 0.85);
    vec2 pic = vec2(h.x / size.x, low);
    float frameP = step(0.40, pic.x) * step(pic.x, 0.66) * step(0.58, pic.y) * step(pic.y, 0.78);
    vec3 art = mix(vec3(0.46, 0.60, 0.70), vec3(0.72, 0.55, 0.36), step(0.5, r));
    col = mix(col, art, frameP * smoothstep(0.15, 0.45, r3));
  } else if (t == tw.y) {
    col = d.y > 0.0 ? vec3(0.88, 0.87, 0.84) : vec3(0.48, 0.34, 0.22);
  } else {
    col = wall * 0.86;
  }
  col *= mix(1.0, 0.58, clamp(h.z / size.z, 0.0, 1.0));
  return col;
}
#endif
`;
}

export function windowUpdateDiffuse(o: WindowShaderOptions): string {
  const h0 = (o.glassHeight - 0.04).toFixed(2);
  const h1 = (o.glassHeight + 0.04).toFixed(2);
  const n0 = (o.maxNormalY - 0.1).toFixed(1);
  const n1 = o.maxNormalY.toFixed(1);
  return /* glsl */ `
#ifdef ${o.define}
  {
    vec3 wc = baseColor.rgb;
    float wl = dot(wc, vec3(0.299, 0.587, 0.114));
    float wbr = wc.b - wc.r;
    float wkey = 0.0;
    bellWinM = 0.0;
    bellWinUV = vec2(0.0);
    bellWinSlot = -1.0;
#ifdef ${o.kitDefine}
  {
    vec2 cuv = vDiffuseUV * 8.0;
    vec2 cid = floor(cuv);
    float wrow = cid.y, wcol = cid.x;
    float slot = wrow * 8.0 + wcol;
    bool isWin = (wrow == 2.0 && wcol >= 3.0 && wcol <= 7.0)
              || (wrow == 7.0 && wcol >= 4.0 && wcol <= 5.0)
              || (wrow == 3.0 && wcol == 0.0);
    if (isWin) {
      vec2 l = clamp((fract(cuv) - 0.0332) / 0.9336, 0.0, 1.0);
      bellWinUV = l;
      bellWinSlot = slot;
      float aa = max(fwidth(l.x), fwidth(l.y)) * 0.75 + 0.0008;
      float fw = 0.072;
      float frame = 1.0 - smoothstep(fw - aa, fw + aa, min(min(l.x, 1.0 - l.x), min(l.y, 1.0 - l.y)));
      float mw = 0.020;
      float mull = 0.0;
      if (slot == 20.0 || slot == 22.0 || slot == 23.0 || slot == 60.0) {
        mull = max(mull, 1.0 - smoothstep(mw - aa, mw + aa, abs(l.x - 0.5)));
      } else if (slot == 21.0) {
        mull = max(mull, 1.0 - smoothstep(mw - aa, mw + aa, abs(l.x - 0.3333)));
        mull = max(mull, 1.0 - smoothstep(mw - aa, mw + aa, abs(l.x - 0.6667)));
      }
      if (slot == 20.0 || slot == 21.0 || slot == 60.0) {
        mull = max(mull, 1.0 - smoothstep(mw - aa, mw + aa, abs(l.y - 0.27)));
      }
      float frameAll = clamp(max(frame, mull), 0.0, 1.0);
      vec3 wn = normalize(vNormalW);
      vec3 wT = normalize(cross(vec3(0.0, 1.0, 0.0), wn + vec3(1e-4, 0.0, 1e-4)));
      vec2 wid = floor(vec2(dot(vPositionW, wT) / 2.3 + 0.37, vPositionW.y / 2.75 + 0.19));
      float wr = bellWinHash(wid + 7.7);
      vec3 fcol = mix(vec3(0.92, 0.91, 0.87), vec3(0.84, 0.82, 0.76), wr);
      fcol *= 0.88 + 0.24 * (1.0 - 0.55 * (abs(l.x - 0.5) + abs(l.y - 0.5)));
      baseColor.rgb = mix(vec3(0.05, 0.065, 0.085), fcol, frameAll);
      bellWinM = 1.0 - frameAll;
    }
  }
#endif
#ifdef ${o.nhaDefine}
    bellNhaT = texture2D(bellNha, vDiffuseUV);
    if (bellWinSlot < 0.0) {
      wkey = (1.0 - smoothstep(${h0}, ${h1}, bellNhaT.b))
           * (1.0 - smoothstep(${n0}, ${n1}, abs(normalize(vNormalW).y)));
    }
#else
    float ckey = smoothstep(0.09, 0.115, wbr) * (1.0 - smoothstep(0.20, 0.23, wbr))
               * step(wc.r, wc.g) * step(wc.g, wc.b) * (1.0 - smoothstep(0.68, 0.74, wl))
               * (1.0 - smoothstep(${n0}, ${n1}, abs(normalize(vNormalW).y)));
#ifdef ${o.kitDefine}
    if (bellWinSlot < 0.0) wkey = 0.0;
#else
    wkey = ckey;
#endif
#endif
    if (bellWinSlot < 0.0) {
      bellWinM = wkey;
      baseColor.rgb = mix(wc, vec3(0.015), wkey);
    }
  }
#endif
`;
}

export function windowBeforeFog(o: WindowShaderOptions): string {
  return /* glsl */ `
#ifdef ${o.define}
  if (bellWinM > 0.01) {
    vec3 wv = normalize(vPositionW - vEyePosition.xyz);
    vec3 wn = normalize(vNormalW);
    if (dot(wn, wv) > 0.0) wn = -wn;
    vec3 wT = normalize(cross(vec3(0.0, 1.0, 0.0), wn + vec3(1e-4, 0.0, 1e-4)));
    vec2 wbay = vec2(0.0);
    float wbound = 0.0;
    vec2 guv = fract(vec2(dot(vPositionW, wT) / 3.0, vPositionW.y / 2.8));
#ifdef ${o.kitDefine}
    if (bellWinSlot >= 0.0) {
      vec2 kuv = clamp((bellWinUV - 0.072) / 0.856, 0.0, 1.0);
      wbay = vec2(kuv.x, 1.0 - kuv.y);
      guv = wbay;
      wbound = 1.0;
    }
#endif
    vec3 room = bellWinRoom(vPositionW, wv, wn, wbay, wbound);
#ifdef BELL_ROOM_ATLAS
    if (bellRoomMix.x > 0.001) {
      vec2 widAtlas = floor(vec2(dot(vPositionW, wT) / 2.3 + 0.37, vPositionW.y / 2.75 + 0.19));
      float style = floor(clamp(bellWinHash(widAtlas + 41.3), 0.0, 0.9999) * 4.0);
      float variant = floor(clamp(bellWinHash(widAtlas + 73.1), 0.0, 0.9999) * 4.0);
      vec2 atlasUv = (vec2(variant, style) + vec2(guv.x, 1.0 - guv.y)) * 0.25;
      vec3 atlasRoom = texture2D(bellRoomAtlas, atlasUv).rgb;
      room = mix(room, atlasRoom, clamp(bellRoomMix.x, 0.0, 1.0));
    }
#endif
    if (wbound > 0.5) {
      float edge = min(min(wbay.x, 1.0 - wbay.x), min(wbay.y, 1.0 - wbay.y));
      float rev = mix(0.55, 1.0, smoothstep(0.0, 0.16, edge));
      rev *= mix(0.68, 1.0, smoothstep(0.0, 0.22, 1.0 - wbay.y));
      room *= rev;
    }
    vec2 wid = floor(vec2(dot(vPositionW, wT) / 2.3 + 0.37, vPositionW.y / 2.75 + 0.19));
    float wr = bellWinHash(wid + 7.7);
    float wr2 = bellWinHash(wid + 19.3);
    float wr3 = bellWinHash(wid + 31.1);
    float night = bellWindow.x;
    float litP = mix(0.16, bellWindow.z, night);
    float lit = step(1.0 - litP, bellWinHash(wid + 3.1));
    vec3 warm = vec3(1.0, 0.84, 0.60);
    vec3 roomLight = mix(vec3(0.36, 0.39, 0.46), warm * 1.25, lit);
    vec3 darkLight = mix(vec3(0.055, 0.07, 0.12), warm * 1.25, lit);
    vec3 col = room * mix(roomLight, darkLight, night);
    if (wr3 < 0.24) {
      // sheer tulle across the whole window with soft vertical folds
      float fold = 0.84 + 0.16 * sin(guv.x * 40.0 + wr * 6.28);
      vec3 tulle = vec3(0.86, 0.87, 0.90) * fold;
      vec3 tulleLight = mix(vec3(0.62, 0.64, 0.68), warm * 1.15, lit);
      col = mix(col, tulle * mix(tulleLight, darkLight * 0.9, night), 0.72);
    } else if (wr3 < 0.50) {
      // side curtains in a fabric colour picked per window
      float openW = 0.14 + 0.22 * wr;
      float cur = max(step(guv.x, 0.5 - 0.5 * openW), step(0.5 + 0.5 * openW, guv.x));
      vec3 fabric = mix(vec3(0.60, 0.36, 0.28), vec3(0.32, 0.42, 0.52), step(0.45, wr2));
      fabric = mix(fabric, vec3(0.78, 0.72, 0.58), step(0.78, wr2));
      fabric *= 0.74 + 0.26 * sin(guv.x * 52.0 + wr * 4.0);
      vec3 fLight = mix(vec3(0.62, 0.64, 0.68), warm * 1.1, lit);
      col = mix(col, fabric * mix(fLight, darkLight * 0.85, night), cur);
    } else if (wr3 < 0.64) {
      // roller blinds lowered over the top part of the glass
      float drop = 0.32 + 0.52 * wr2;
      float blind = step(1.0 - drop, guv.y);
      float slat = 0.80 + 0.20 * step(0.5, fract(guv.y * 26.0));
      vec3 bcol = mix(vec3(0.76, 0.73, 0.66), vec3(0.86, 0.85, 0.82), wr) * slat;
      vec3 bLight = mix(vec3(0.60, 0.62, 0.66), warm * 1.05, lit);
      col = mix(col, bcol * mix(bLight, darkLight * 0.8, night), blind);
    }
    // The street glass mirrors: ground, bright horizon, blue sky. The pane replaces the room by
    // the mirrored share, strongest at a flat angle, and each pane leans a little its own way.
    float facingGlass = 1.0 - max(dot(-wv, wn), 0.0);
    float fres = 0.14 + 0.66 * facingGlass * facingGlass * facingGlass;
    float lean = reflect(wv, wn).y + (wr - 0.5) * 0.16 + (guv.x - 0.5) * 0.05;
    vec3 sky = mix(vec3(0.86, 0.90, 0.94), vec3(0.36, 0.55, 0.84), smoothstep(0.06, 0.62, lean));
    sky = mix(vec3(0.27, 0.30, 0.27), sky, smoothstep(-0.05, 0.05, lean));
    col = mix(col, sky, fres * (1.0 - 0.95 * night) * (1.0 - 0.45 * lit));
    color.rgb = mix(color.rgb, col, clamp(bellWinM, 0.0, 1.0));
  }
#endif
`;
}
