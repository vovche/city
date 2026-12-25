// A light civil helicopter of the game's own design, built in code, plus its helipad. The local
// origin is the ground contact under the skids and the nose looks to -z. Parts are coloured by
// vertex colours and merged, so the aircraft costs about ten draw calls.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { interior, lamps, pilotFigure, skids, topAndTail } from './helicopter-fittings';
import { createHelipad } from './helicopter-pad';
import { hullFrames, hullGlass, hullSkin, tailBoom } from './helicopter-hull';
import { merge } from './helicopter-parts';
import { discMesh, mainBlades, tailBlades } from './helicopter-blades';

export interface HelicopterModel {
  readonly root: TransformNode;
  readonly pad: TransformNode;
  /** Everything but the rotors; it tips over in a crash. */
  readonly body: TransformNode;
  /** Carries the dark patch on the ground; disabled in flight. */
  readonly shadeAnchor: Mesh;
  readonly pilot: Mesh;
  readonly mainRotor: TransformNode;
  readonly tailRotor: TransformNode;
  readonly blades: readonly Mesh[];
  readonly discs: readonly Mesh[];
  dispose(): void;
}

const MAIN_ROTOR_AT = [0, 3.3, -0.15] as const;
const TAIL_ROTOR_AT = [0.3, 2.15, 4.98] as const;

export function createHelicopterModel(scene: Scene): HelicopterModel {
  const material = (name: string, specular: number): StandardMaterial => {
    const mat = new StandardMaterial(`heli/${name}`, scene);
    mat.diffuseColor = Color3.White();
    mat.specularColor = new Color3(specular, specular, specular);
    return mat;
  };
  const paintMat = material('paint', 0.35);
  // The hull is open at the glazing: both sides are seen from inside.
  paintMat.backFaceCulling = false;
  paintMat.twoSidedLighting = true;
  const glassMat = material('glass', 0.9);
  glassMat.backFaceCulling = false;
  glassMat.twoSidedLighting = true;
  const lampMat = material('lamp', 0);
  lampMat.disableLighting = true;
  lampMat.emissiveColor = Color3.White();
  const discMat = material('disc', 0);
  discMat.backFaceCulling = false;
  discMat.emissiveColor = new Color3(0.25, 0.25, 0.27);

  const root = new TransformNode('heli/root', scene);
  const node = (name: string, parent: TransformNode): TransformNode => {
    const made = new TransformNode(name, scene);
    made.parent = parent;
    return made;
  };
  const body = node('heli/body', root);
  const mainRotor = node('heli/rotor/main', root);
  const tailRotor = node('heli/rotor/tail', root);

  merge(
    'heli/body/paint',
    [
      hullSkin(scene),
      ...hullFrames(scene),
      ...tailBoom(scene),
      ...topAndTail(scene),
      ...skids(scene),
      ...interior(scene),
    ],
    paintMat,
    body,
  );
  const glass = merge('heli/body/glass', [hullGlass(scene)], glassMat, body);
  glass.hasVertexAlpha = true;
  merge('heli/body/lamps', lamps(scene), lampMat, body);
  const pilot = merge('heli/body/pilot', pilotFigure(scene), paintMat, body);
  pilot.setEnabled(false);

  const blades = [
    merge('heli/rotor/main/blades', mainBlades(scene), paintMat, mainRotor),
    merge('heli/rotor/tail/blades', tailBlades(scene), paintMat, tailRotor),
  ];
  const discs = [
    merge('heli/rotor/main/disc', [discMesh(scene, 4.3, 'y')], discMat, mainRotor),
    merge('heli/rotor/tail/disc', [discMesh(scene, 0.82, 'x')], discMat, tailRotor),
  ];
  for (const disc of discs) {
    disc.hasVertexAlpha = true;
    disc.setEnabled(false);
  }
  mainRotor.position.set(...MAIN_ROTOR_AT);
  tailRotor.position.set(...TAIL_ROTOR_AT);

  const shadeAnchor = new Mesh('heli/shade', scene);
  shadeAnchor.parent = root;
  const helipad = createHelipad(scene);

  return {
    root,
    pad: helipad.pad,
    body,
    shadeAnchor,
    pilot,
    mainRotor,
    tailRotor,
    blades,
    discs,
    dispose() {
      root.dispose(false, true);
      helipad.dispose();
      for (const mat of [paintMat, glassMat, lampMat, discMat]) mat.dispose();
    },
  };
}
