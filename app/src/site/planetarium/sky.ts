// The sky on the dome: the stars and the Moon of the game's own night (sky/), the light pointer,
// and the figures with their names. Built in world axes round the middle of the dome.
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import '@babylonjs/core/Engines/Extensions/engine.rawTexture';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { Material } from '@babylonjs/core/Materials/material';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Vector4 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { NOISE_GLSL } from '../../render/light/light-glsl';
import { SKY_LIGHTS_GLSL } from '../../render/light/sky-glsl';
import { toDirection, type Direction } from '../../sky/astronomy';
import { realSky } from '../../sky/real-sky';
import { MAP_HEIGHT, MAP_WIDTH } from '../../sky/star-map';
import { ATLAS_SIZE, createAtlas, type Region } from '../cathedral/atlas';
import { createMaterials } from '../cathedral/materials';
import { add, createBuilder, cross, scale, unit, type Rgb, type Vec } from '../indoor/builder';
import type { Figure } from './figures';
import { DOME } from './plan';

const VERTEX = `precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vPos;
void main() {
  vPos = position;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

const FRAGMENT = `precision highp float;
precision highp int;
varying vec3 vPos;
uniform highp sampler2D uStarMap;
uniform vec4 uMoon;
uniform vec4 uMoonSun;
/** Direction, and whether it is on. */
uniform vec4 uPointer;
uniform float uLights;
uniform float uWhite;
// The clear night of the town's sky shader; a projected star does not twinkle.
#define uSun vec4(0.0, -1.0, 0.0, 1.0)
#define uSky vec4(0.0, 0.0, 0.0, 1.0)
#define uBounce vec4(0.0)
#define uEye vec4(0.0)
#define uSunLight vec4(0.0)
#define uZenith vec4(0.0022, 0.0034, 0.0095, 0.0)
#define uHorizon vec4(0.008, 0.011, 0.024, 0.0)
${NOISE_GLSL}
${SKY_LIGHTS_GLSL}
void main() {
  vec3 d = normalize(vPos);
  vec3 night = pow(clamp(withLights(vec3(0.0), d), 0.0, 1.0), vec3(1.0 / 2.2));
  float away = acos(clamp(dot(d, uPointer.xyz), -1.0, 1.0));
  float ring = smoothstep(0.006, 0.002, abs(away - 0.03)) + 0.12 * smoothstep(0.03, 0.026, away);
  night += uPointer.w * ring * vec3(0.75, 0.3, 0.22);
  vec3 plain = vec3(0.84, 0.86, 0.9) * (0.78 + 0.18 * d.y) * uWhite;
  gl_FragColor = vec4(mix(night, plain, uLights), 1.0);
}`;

const LINE_FRAGMENT = `precision highp float;
uniform float glow;
void main() {
  gl_FragColor = vec4(vec3(0.3, 0.5, 0.85) * glow, 1.0);
}`;

const LINE_RADIUS = DOME.radius - 0.05;
const LINE_M = 0.03;
const NAME: Rgb = [0.75, 0.8, 0.95];
const TITLE: Rgb = [1, 0.82, 0.4];
const MARK: Rgb = [0.55, 0.6, 0.7];
const LABEL = { width: 1300, height: 110 };
const SIDES = [
  ['Північ', 0],
  ['Схід', 90],
  ['Південь', 180],
  ['Захід', 270],
] as const;

/** `degrees` nearer to the horizon, but not down to it. */
function below([x, y, z]: Direction, degrees: number): Direction {
  const azimuth = (Math.atan2(x, -z) * 180) / Math.PI;
  const altitude = (Math.asin(y) * 180) / Math.PI;
  return toDirection({ azimuth, altitude: Math.max(altitude - degrees, 6) });
}

export interface DomeFrame {
  /** Light of the hall, 1 on, 0 dark. */
  lights: number;
  /** Brightness of the lit dome, 1 by day. */
  white: number;
  pointer: Direction | null;
  brightness(figure: number): number;
  named(figure: number): boolean;
}

export function createDomeSky(
  scene: Scene,
  root: TransformNode,
  at: Date,
  figures: readonly Figure[],
  small: boolean,
) {
  const sky = realSky(at);
  const stars = new RawTexture(
    sky.stars,
    MAP_WIDTH,
    MAP_HEIGHT,
    Constants.TEXTUREFORMAT_RGBA,
    scene,
    false,
    false,
    Constants.TEXTURE_NEAREST_SAMPLINGMODE,
  );
  const material = new ShaderMaterial(
    'planetarium-dome',
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    {
      attributes: ['position'],
      uniforms: ['worldViewProjection', 'uMoon', 'uMoonSun', 'uPointer', 'uLights', 'uWhite'],
      samplers: ['uStarMap'],
    },
  );
  material.backFaceCulling = false;
  material.setTexture('uStarMap', stars);
  const { direction, illuminated } = sky.moon;
  material.setVector4(
    'uMoon',
    new Vector4(...direction, direction[1] > 0 ? Math.max(illuminated, 0.01) : 0),
  );
  material.setVector4('uMoonSun', new Vector4(...sky.sun, 0));

  const pixels = small ? ATLAS_SIZE / 4 : ATLAS_SIZE / 2;
  const labels = new DynamicTexture('planetarium-labels', pixels, scene, true);
  labels.hasAlpha = true;
  const atlas = createAtlas(labels.getContext() as CanvasRenderingContext2D, pixels);
  const white = atlas.add(64, 64, (c, w, h) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, w, h);
  });
  const written = (text: string): Region =>
    atlas.add(LABEL.width, LABEL.height, (c, w, h) => {
      c.font = `600 ${h * 0.78}px system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#ffffff';
      c.fillText(text, w / 2, h / 2, w * 0.98);
    });
  const drawn = createMaterials(scene, labels);

  const pen = () => createBuilder<'dome'>(white, () => [1, 1, 1], 'dome');
  type Builder = ReturnType<typeof pen>;
  const part = (name: string, material: Material, draw: (builder: Builder) => void): Mesh => {
    const builder = pen();
    draw(builder);
    const mesh = builder.toMesh(name, scene);
    mesh.parent = root;
    mesh.material = material;
    mesh.isPickable = false;
    mesh.visibility = 0;
    return mesh;
  };

  /** A straight line of the sky between two of its places. */
  const line = (builder: Builder, a: Direction, b: Direction): void => {
    const side = scale(unit(cross(a, b)), LINE_M / 2);
    builder.sheet(
      (s, t) => {
        const p = scale(unit(add(scale(a, 1 - t), scale(b, t))), LINE_RADIUS);
        return { p: add(p, scale(side, s * 2 - 1)), n: [0, 1, 0] };
      },
      1,
      10,
      { color: [1, 1, 1] },
    );
  };
  const label = (builder: Builder, text: string, at: Direction, high: number, color: Rgb): void => {
    const right = unit(cross(at, [0, 1, 0]));
    const up = cross(right, at);
    const wide = (high * LABEL.width) / LABEL.height;
    const from: Vec = add(
      scale(at, LINE_RADIUS - 0.1),
      add(scale(right, -wide / 2), scale(up, -high / 2)),
    );
    builder.face(from, scale(right, wide), scale(up, high), { color, region: written(text) }, 9);
  };

  const inks = figures.map(() => {
    const ink = new ShaderMaterial(
      'planetarium-line',
      scene,
      { vertexSource: VERTEX, fragmentSource: LINE_FRAGMENT },
      {
        attributes: ['position'],
        uniforms: ['worldViewProjection', 'glow'],
        needAlphaBlending: true,
      },
    );
    ink.backFaceCulling = false;
    ink.alphaMode = Constants.ALPHA_ADD;
    ink.disableDepthWrite = true;
    return ink;
  });
  const lines = figures.map((figure, i) =>
    part(`planetarium-figure-${i}`, inks[i]!, builder => {
      for (const path of figure.paths)
        path.slice(1).forEach((point, k) => line(builder, path[k]!, point));
    }),
  );
  const names = figures.map((figure, i) =>
    part(`planetarium-names-${i}`, drawn.light, builder => {
      for (const { text, at } of figure.names) label(builder, text, below(at, 2.4), 0.2, NAME);
      const lowest = figure.paths.flat().reduce((a, b) => (b[1] < a[1] ? b : a));
      // One star has only its own name.
      if (figure.aim !== figure.names[0]!.at)
        label(builder, figure.title, below(lowest, 6), 0.32, TITLE);
    }),
  );
  const marks = part('planetarium-marks', drawn.light, builder => {
    for (const [text, azimuth] of SIDES)
      label(builder, text, toDirection({ azimuth, altitude: 2.5 }), 0.24, MARK);
  });
  labels.update(true);

  const shell = pen();
  shell.sheet(
    (s, t) => {
      const [a, h] = [s * Math.PI * 2, (t * Math.PI) / 2];
      const p: Vec = [Math.cos(h) * Math.sin(a), Math.sin(h), -Math.cos(h) * Math.cos(a)];
      return { p: scale(p, DOME.radius), n: scale(p, -1) };
    },
    64,
    18,
    { color: [1, 1, 1] },
  );
  const dome = shell.toMesh('planetarium-dome', scene);
  dome.parent = root;
  dome.material = material;
  dome.isPickable = false;

  return {
    meshes: [dome, ...lines, ...names, marks],
    dome,
    material,
    frame({ lights, white, pointer, brightness, named }: DomeFrame): void {
      const dark = 1 - lights;
      material.setFloat('uLights', lights);
      material.setFloat('uWhite', white);
      material.setVector4('uPointer', new Vector4(...(pointer ?? [0, 1, 0]), pointer ? dark : 0));
      lines.forEach((mesh, i) => {
        const glow = dark > 0.5 ? brightness(i) : 0;
        mesh.visibility = glow > 0 ? 1 : 0;
        inks[i]!.setFloat('glow', glow);
      });
      names.forEach((mesh, i) => (mesh.visibility = dark > 0.5 && named(i) ? 1 : 0));
      marks.visibility = dark > 0.5 ? 1 : 0;
    },
    dispose(): void {
      for (const mesh of [dome, ...lines, ...names, marks]) mesh.dispose();
      material.dispose();
      for (const ink of inks) ink.dispose();
      drawn.dispose();
      labels.dispose();
      stars.dispose();
    },
  };
}
export type DomeSky = ReturnType<typeof createDomeSky>;
