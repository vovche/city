// Materials of the hero cars: classic-lit StandardMaterials (the city look has image processing
// off) with a procedural equirectangular sky/street reflection, so the paint gets a horizon line,
// clear-coat fresnel and sharp sun glints without an HDR environment. Shared slots are created
// once per scene; the paint slot is per palette colour.
import { FresnelParameters } from '@babylonjs/core/Materials/fresnelParameters';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { CAR_PAINTS } from '../../traffic/car-model';
import { SLOT_COUNT, Slot } from './hero-slots';

const ENV_WIDTH = 256;
const ENV_HEIGHT = 128;

/** Linear-ish RGB 0…1 of the reflected world by elevation (−1 down … +1 up) and azimuth. */
function envColor(elevation: number, azimuth: number): [number, number, number] {
  if (elevation >= 0) {
    // Sky: hazy pale horizon to a deep blue zenith, a soft glow on the sun side.
    const t = Math.pow(elevation, 0.5);
    const glow = Math.max(0, Math.cos(azimuth - 0.9)) ** 8 * (1 - t) * 0.2;
    // Low building silhouettes break the horizon (deterministic per azimuth column).
    const column = Math.floor(((azimuth + Math.PI) / (2 * Math.PI)) * 48);
    const skyline = 0.03 + 0.09 * fract(Math.sin(column * 12.9898) * 43758.5453);
    if (elevation < skyline) return [0.3, 0.31, 0.34];
    return [0.78 - 0.5 * t + glow, 0.84 - 0.4 * t + glow, 0.92 - 0.2 * t + glow * 0.6];
  }
  // Ground: dark street with a lighter band right below the horizon.
  const d = Math.pow(-elevation, 0.5);
  const v = 0.26 - 0.2 * d;
  return [v, v, v * 1.04];
}

function fract(x: number): number {
  return x - Math.floor(x);
}

/** Deterministic equirectangular reflection map (RGBA8). */
export function buildEnvPixels(): Uint8Array {
  const data = new Uint8Array(ENV_WIDTH * ENV_HEIGHT * 4);
  for (let y = 0; y < ENV_HEIGHT; y++) {
    // Row 0 is the bottom of the texture: the street first, the zenith last.
    const elevation = (2 * (y + 0.5)) / ENV_HEIGHT - 1;
    for (let x = 0; x < ENV_WIDTH; x++) {
      const azimuth = ((x + 0.5) / ENV_WIDTH) * Math.PI * 2 - Math.PI;
      const [r, g, b] = envColor(elevation, azimuth);
      const i = (y * ENV_WIDTH + x) * 4;
      data[i] = Math.round(Math.min(r, 1) * 255);
      data[i + 1] = Math.round(Math.min(g, 1) * 255);
      data[i + 2] = Math.round(Math.min(b, 1) * 255);
      data[i + 3] = 255;
    }
  }
  return data;
}

interface SlotLook {
  diffuse: Color3;
  specular: number;
  power: number;
  /** Reflection strength at normal incidence and at grazing angles (0 = no reflection). */
  reflect: [number, number];
  emissive?: Color3;
}

const LOOKS: Record<Exclude<Slot, 0>, SlotLook> = {
  [Slot.glass]: {
    diffuse: new Color3(0.02, 0.025, 0.03),
    specular: 1,
    power: 256,
    reflect: [0.1, 0.5],
  },
  [Slot.gloss]: {
    diffuse: new Color3(0.015, 0.015, 0.018),
    specular: 0.9,
    power: 160,
    reflect: [0.12, 0.6],
  },
  [Slot.plastic]: {
    diffuse: new Color3(0.035, 0.035, 0.038),
    specular: 0.12,
    power: 24,
    reflect: [0, 0],
  },
  [Slot.chrome]: {
    diffuse: new Color3(0.12, 0.12, 0.13),
    specular: 1,
    power: 220,
    reflect: [0.6, 0.8],
  },
  [Slot.tyre]: {
    diffuse: new Color3(0.03, 0.03, 0.032),
    specular: 0.06,
    power: 12,
    reflect: [0, 0],
  },
  [Slot.rim]: {
    diffuse: new Color3(0.26, 0.27, 0.29),
    specular: 0.9,
    power: 90,
    reflect: [0.22, 0.45],
  },
  [Slot.disc]: {
    diffuse: new Color3(0.11, 0.11, 0.115),
    specular: 0.4,
    power: 40,
    reflect: [0, 0],
  },
  [Slot.caliper]: {
    diffuse: new Color3(0.75, 0.06, 0.03),
    specular: 0.6,
    power: 60,
    reflect: [0, 0],
  },
  [Slot.lamp]: {
    diffuse: new Color3(0.06, 0.065, 0.07),
    specular: 1,
    power: 200,
    reflect: [0.45, 0.9],
  },
  [Slot.drl]: {
    diffuse: new Color3(0.9, 0.95, 1),
    specular: 1,
    power: 200,
    reflect: [0, 0],
    emissive: new Color3(0.92, 0.96, 1),
  },
  [Slot.tail]: {
    diffuse: new Color3(0.5, 0.03, 0.02),
    specular: 0.4,
    power: 60,
    reflect: [0, 0],
    emissive: new Color3(1, 0.1, 0.07),
  },
  [Slot.plate]: {
    diffuse: new Color3(0.85, 0.86, 0.85),
    specular: 0.2,
    power: 30,
    reflect: [0, 0],
    emissive: new Color3(0.12, 0.12, 0.12),
  },
  [Slot.well]: { diffuse: new Color3(0.012, 0.012, 0.012), specular: 0, power: 1, reflect: [0, 0] },
  [Slot.lens]: {
    diffuse: new Color3(0.08, 0.006, 0.006),
    specular: 1,
    power: 220,
    reflect: [0.15, 0.7],
    emissive: new Color3(0.07, 0.0, 0.0),
  },
};

const PAINT_SPECULAR = 0.9;
const PAINT_POWER = 180;
const PAINT_REFLECT: [number, number] = [0.18, 0.55];
const PAINT_DEPTH = 0.82;

export interface HeroMaterials {
  /** MultiMaterial with the slot order of hero-slots; one per palette paint. */
  forPaint(paint: number): MultiMaterial;
  dispose(): void;
}

export function createHeroMaterials(scene: Scene): HeroMaterials {
  const env = RawTexture.CreateRGBATexture(
    buildEnvPixels(),
    ENV_WIDTH,
    ENV_HEIGHT,
    scene,
    true,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
  );
  env.name = 'hero-car/env';
  env.coordinatesMode = Texture.EQUIRECTANGULAR_MODE;

  const make = (name: string, look: SlotLook): StandardMaterial => {
    const material = new StandardMaterial(`hero-car/${name}`, scene);
    material.diffuseColor = look.diffuse.clone();
    material.specularColor = new Color3(look.specular, look.specular, look.specular);
    material.specularPower = look.power;
    material.ambientColor = Color3.Black();
    if (look.emissive) material.emissiveColor = look.emissive.clone();
    if (look.reflect[1] > 0) {
      material.reflectionTexture = env;
      material.reflectionFresnelParameters = new FresnelParameters({
        bias: 0,
        power: 2.2,
        leftColor: new Color3(look.reflect[1], look.reflect[1], look.reflect[1]),
        rightColor: new Color3(look.reflect[0], look.reflect[0], look.reflect[0]),
      });
    }
    return material;
  };

  const shared: StandardMaterial[] = [];
  for (let slot = 1; slot < SLOT_COUNT; slot++) {
    shared[slot] = make(`slot-${slot}`, LOOKS[slot as Exclude<Slot, 0>]);
  }
  const multis = new Map<number, MultiMaterial>();
  const paints: StandardMaterial[] = [];

  return {
    forPaint(paint) {
      const slot = ((paint % CAR_PAINTS.length) + CAR_PAINTS.length) % CAR_PAINTS.length;
      const existing = multis.get(slot);
      if (existing) return existing;
      const material = make(`paint-${slot}`, {
        // Slightly deeper than the palette: the clear-coat reflection adds the light back.
        diffuse: CAR_PAINTS[slot]!.scale(PAINT_DEPTH),
        specular: PAINT_SPECULAR,
        power: PAINT_POWER,
        reflect: PAINT_REFLECT,
      });
      paints.push(material);
      const multi = new MultiMaterial(`hero-car/multi-${slot}`, scene);
      multi.subMaterials = [material, ...shared.slice(1)];
      multis.set(slot, multi);
      return multi;
    },
    dispose() {
      for (const multi of multis.values()) multi.dispose();
      for (const material of [...paints, ...shared]) material?.dispose();
      env.dispose();
      multis.clear();
    },
  };
}
