// Working lamps of the traffic lights. The poles and their three dull squares are part of the map
// (map/generator, add_traffic_light); thin instances cover them with lamps that are dark or lit,
// and a soft additive halo around the lit one carries it through the night.
import { Constants } from '@babylonjs/core/Engines/constants';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { RoadRules } from './road-rules';
import type { SignalColor } from './signal-phase';

/** Heights of the three lamps on the pole and their size, as the map draws them, m. */
const LAMPS: readonly { color: SignalColor; y: number; rgb: [number, number, number] }[] = [
  { color: 'red', y: 3.36, rgb: [1, 0.08, 0.05] },
  { color: 'amber', y: 3.04, rgb: [1, 0.62, 0.05] },
  { color: 'green', y: 2.72, rgb: [0.1, 1, 0.45] },
];
const LAMP_M = 0.22;
const HALO_M = 0.85;
/** In front of the painted square, m. */
const LAMP_OUT_M = 0.1;
const HALO_OUT_M = 0.12;
/** A lit glass lies just over the dark one, m. */
const LIT_STEP_M = 0.005;
/** What an unlit glass still shows, as a share of its colour. */
const DARK = 0.07;
const HALO_STRENGTH = 0.45;
const HALO_PIXELS = 32;

export interface SignalLamps {
  update(): void;
  dispose(): void;
}

function haloTexture(scene: Scene): RawTexture {
  const data = new Uint8Array(HALO_PIXELS * HALO_PIXELS * 4);
  for (let y = 0; y < HALO_PIXELS; y++)
    for (let x = 0; x < HALO_PIXELS; x++) {
      const d = Math.hypot(x + 0.5 - HALO_PIXELS / 2, y + 0.5 - HALO_PIXELS / 2);
      const glow = Math.max(0, 1 - d / (HALO_PIXELS / 2)) ** 2 * 255;
      data.set([glow, glow, glow, 255], (y * HALO_PIXELS + x) * 4);
    }
  const texture = RawTexture.CreateRGBATexture(data, HALO_PIXELS, HALO_PIXELS, scene, false);
  texture.getAlphaFromRGB = true;
  return texture;
}

const NOTHING = Matrix.Zero();

interface Layer {
  mesh: Mesh;
  material: StandardMaterial;
  /** Draws the heads for which `on` holds. */
  show(on: (pole: number) => boolean): void;
}

export function createSignalLamps(scene: Scene, rules: RoadRules): SignalLamps | null {
  const { poles } = rules;
  if (poles.length === 0) return null;
  const texture = haloTexture(scene);

  /** Squares of one colour, at the height of lamp `l` on every head. */
  const layer = (l: number, kind: 'dark' | 'lit' | 'halo'): Layer => {
    const lamp = LAMPS[l]!;
    // "marker" in the name makes the page lighting show the colour as its own light.
    const name = `dynamic/signals/marker-${kind}-${lamp.color}`;
    const halo = kind === 'halo';
    const mesh = MeshBuilder.CreatePlane(name, { size: halo ? HALO_M : LAMP_M }, scene);
    const material = new StandardMaterial(name, scene);
    material.disableLighting = true;
    material.diffuseColor = new Color3(0, 0, 0);
    material.specularColor = new Color3(0, 0, 0);
    const strength = kind === 'dark' ? DARK : halo ? HALO_STRENGTH : 1;
    material.emissiveColor = new Color3(...lamp.rgb).scale(strength);
    material.backFaceCulling = false;
    // Blended passes come after the whole town: an opaque square here ends up under the painted one.
    material.alpha = 0.999;
    if (halo) {
      // Emissive colour adds to an emissive texture; only the opacity shapes the halo.
      material.opacityTexture = texture;
      material.alphaMode = Constants.ALPHA_ADD;
      material.disableDepthWrite = true;
    }
    mesh.material = material;
    mesh.alphaIndex = ['dark', 'lit', 'halo'].indexOf(kind);
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;

    const out = halo ? HALO_OUT_M : LAMP_OUT_M + (kind === 'lit' ? LIT_STEP_M : 0);
    const turn = new Quaternion();
    const at = new Vector3();
    const places = poles.map(pole => {
      // A plane looks to −z; turn that onto the way the lamps face.
      Quaternion.FromEulerAnglesToRef(0, Math.atan2(-pole.nx, -pole.nz), 0, turn);
      at.set(pole.x + pole.nx * out, pole.ground + lamp.y, pole.z + pole.nz * out);
      return Matrix.Compose(Vector3.OneReadOnly, turn, at);
    });
    const matrices = new Float32Array(poles.length * 16);
    places.forEach((place, p) => place.copyToArray(matrices, p * 16));
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, false);
    return {
      mesh,
      material,
      // The instances never change in number: the town's renderer keeps its list of meshes, so
      // an unlit head is one scaled to nothing.
      show(on) {
        places.forEach((place, p) => (on(p) ? place : NOTHING).copyToArray(matrices, p * 16));
        mesh.thinInstanceBufferUpdated('matrix');
      },
    };
  };

  const dark = LAMPS.map((_, l) => layer(l, 'dark'));
  const lit = LAMPS.map((_, l) => [layer(l, 'lit'), layer(l, 'halo')]);
  const shown: (SignalColor | null)[] = poles.map(() => null);

  return {
    update() {
      let changed = false;
      for (let p = 0; p < poles.length; p++) {
        const color = rules.color(poles[p]!);
        changed ||= shown[p] !== color;
        shown[p] = color;
      }
      if (!changed) return;
      LAMPS.forEach((lamp, l) => {
        for (const part of lit[l]!) part.show(p => shown[p] === lamp.color);
      });
    },
    dispose() {
      for (const part of [...dark, ...lit.flat()]) {
        part.mesh.dispose();
        part.material.dispose();
      }
      texture.dispose();
    },
  };
}
