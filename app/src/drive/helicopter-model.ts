// A small bright sightseeing helicopter built from primitives, plus its helipad marking. The
// model's local origin is the ground contact under the skids and its nose looks to -z. Parts of
// one material are merged so the whole aircraft costs about nine draw calls.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';

export interface HelicopterModel {
  readonly root: TransformNode;
  readonly pad: TransformNode;
  readonly body: Mesh;
  readonly mainRotor: TransformNode;
  readonly tailRotor: TransformNode;
  dispose(): void;
}

type Rgb = readonly [number, number, number];

function material(scene: Scene, name: string, colour: Rgb, specular = 0.25): StandardMaterial {
  const mat = new StandardMaterial(`heli/${name}`, scene);
  mat.diffuseColor = new Color3(colour[0], colour[1], colour[2]);
  mat.specularColor = new Color3(specular, specular, specular);
  return mat;
}

export function createHelicopterModel(scene: Scene): HelicopterModel {
  const bodyMat = material(scene, 'body', [0.9, 0.42, 0.06], 0.35);
  const darkMat = material(scene, 'dark', [0.09, 0.11, 0.14], 0.18);
  const glassMat = material(scene, 'glass', [0.08, 0.18, 0.28], 0.65);
  const bladeMat = material(scene, 'blade', [0.14, 0.15, 0.17], 0.2);
  const padMat = material(scene, 'pad', [0.13, 0.22, 0.19], 0.08);
  const markMat = material(scene, 'mark', [0.9, 0.9, 0.82], 0.05);
  const beaconMat = material(scene, 'beacon', [0.9, 0.08, 0.05], 0.1);
  beaconMat.emissiveColor = new Color3(0.8, 0.05, 0.03);

  const root = new TransformNode('heli/root', scene);
  const pad = new TransformNode('heli/pad', scene);
  const mainRotor = new TransformNode('heli/rotor/main', scene);
  const tailRotor = new TransformNode('heli/rotor/tail', scene);
  mainRotor.parent = root;
  tailRotor.parent = root;

  const group = <T extends Mesh>(mesh: T, parent: TransformNode): T => {
    mesh.parent = parent;
    return mesh;
  };
  const merge = (
    name: string,
    parts: readonly Mesh[],
    mat: StandardMaterial,
    parent: TransformNode,
  ): Mesh => {
    const merged = parts.length === 1 ? parts[0]! : Mesh.MergeMeshes([...parts], true, true);
    if (!merged) throw new Error(`${name} could not be merged`);
    merged.name = name;
    merged.material = mat;
    merged.parent = parent;
    merged.isPickable = false;
    return merged;
  };

  const bodyParts: Mesh[] = [];
  const darkParts: Mesh[] = [];
  const glassParts: Mesh[] = [];
  const mainBlades: Mesh[] = [];
  const mainTips: Mesh[] = [];
  const tailBlades: Mesh[] = [];
  const padMarks: Mesh[] = [];

  // Skids and their struts.
  for (const side of [-1, 1]) {
    const label = side < 0 ? 'left' : 'right';
    const skid = group(
      MeshBuilder.CreateCylinder(
        `heli/body/skid-${label}`,
        { height: 4.0, diameter: 0.13, tessellation: 6 },
        scene,
      ),
      root,
    );
    skid.rotation.x = Math.PI / 2;
    skid.position.set(side * 0.92, 0.1, 0.15);
    darkParts.push(skid);
    for (const z of [-0.85, 0.95]) {
      const strut = group(
        MeshBuilder.CreateBox(
          `heli/body/strut-${label}-${z < 0 ? 'front' : 'rear'}`,
          { width: 0.08, height: 0.86, depth: 0.1 },
          scene,
        ),
        root,
      );
      strut.position.set(side * 0.74, 0.5, z);
      strut.rotation.z = side * -0.16;
      darkParts.push(strut);
    }
  }

  // Fuselage, belly and cabin glass.
  const fuselage = group(
    MeshBuilder.CreateSphere('heli/body/fuselage', { diameter: 2.2, segments: 12 }, scene),
    root,
  );
  fuselage.scaling.set(0.95, 0.82, 1.75);
  fuselage.position.set(0, 1.78, -0.1);
  bodyParts.push(fuselage);
  const cabin = group(
    MeshBuilder.CreateSphere('heli/body/cabin', { diameter: 1.35, segments: 10 }, scene),
    root,
  );
  cabin.scaling.set(0.82, 0.7, 1.16);
  cabin.position.set(0, 2.06, -1.0);
  glassParts.push(cabin);
  const belly = group(
    MeshBuilder.CreateBox('heli/body/belly', { width: 1.05, height: 0.18, depth: 2.05 }, scene),
    root,
  );
  belly.position.set(0, 1.05, 0);
  darkParts.push(belly);

  // Tail boom, fin and stabilizer.
  const boom = group(
    MeshBuilder.CreateCylinder(
      'heli/body/boom',
      { height: 4.1, diameterTop: 0.2, diameterBottom: 0.42, tessellation: 8 },
      scene,
    ),
    root,
  );
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 1.85, 3.0);
  bodyParts.push(boom);
  const fin = group(
    MeshBuilder.CreateBox('heli/body/fin', { width: 0.13, height: 1.1, depth: 0.72 }, scene),
    root,
  );
  fin.position.set(0, 2.55, 4.8);
  bodyParts.push(fin);
  const stabilizer = group(
    MeshBuilder.CreateBox('heli/body/stabilizer', { width: 1.6, height: 0.08, depth: 0.42 }, scene),
    root,
  );
  stabilizer.position.set(0, 1.92, 4.25);
  bodyParts.push(stabilizer);

  // Main rotor: mast and hub are static with the body; blades and tips spin together.
  const mast = group(
    MeshBuilder.CreateCylinder(
      'heli/body/mast',
      { height: 0.55, diameter: 0.2, tessellation: 6 },
      scene,
    ),
    root,
  );
  mast.position.set(0, 2.86, -0.15);
  darkParts.push(mast);
  const hub = group(
    MeshBuilder.CreateCylinder(
      'heli/body/hub',
      { height: 0.18, diameter: 0.34, tessellation: 8 },
      scene,
    ),
    root,
  );
  hub.position.set(0, 3.18, -0.15);
  darkParts.push(hub);
  for (let i = 0; i < 4; i++) {
    const blade = group(
      MeshBuilder.CreateBox(
        `heli/body/blade-${i}`,
        { width: 5.8, height: 0.065, depth: 0.24 },
        scene,
      ),
      mainRotor,
    );
    blade.rotation.y = (i * Math.PI) / 2;
    mainBlades.push(blade);
    const tip = group(
      MeshBuilder.CreateBox(
        `heli/body/blade-tip-${i}`,
        { width: 0.34, height: 0.075, depth: 0.26 },
        scene,
      ),
      mainRotor,
    );
    const arm = 2.72;
    tip.position.set(Math.cos(blade.rotation.y) * arm, 0, -Math.sin(blade.rotation.y) * arm);
    tip.rotation.y = blade.rotation.y;
    mainTips.push(tip);
  }

  // Tail rotor.
  for (let i = 0; i < 2; i++) {
    const blade = group(
      MeshBuilder.CreateBox(
        `heli/body/tail-blade-${i}`,
        { width: 0.055, height: 1.55, depth: 0.17 },
        scene,
      ),
      tailRotor,
    );
    blade.rotation.x = (i * Math.PI) / 2;
    tailBlades.push(blade);
  }
  const beacon = merge(
    'heli/beacon/top',
    [
      group(
        MeshBuilder.CreateSphere('heli/beacon/raw', { diameter: 0.14, segments: 6 }, scene),
        root,
      ),
    ],
    beaconMat,
    root,
  );
  beacon.position.set(0, 3.16, 4.9);

  // Helipad marking stays on the ground; the caller puts `pad` at the site.
  const disc = group(
    MeshBuilder.CreateCylinder(
      'heli/pad/disc',
      { height: 0.06, diameter: 14, tessellation: 24 },
      scene,
    ),
    pad,
  );
  const bar = (name: string, width: number, depth: number, x: number, z: number): void => {
    const box = group(
      MeshBuilder.CreateBox(`heli/pad/${name}`, { width, height: 0.025, depth }, scene),
      pad,
    );
    box.position.set(x, 0.04, z);
    padMarks.push(box);
  };
  bar('h-left', 0.42, 3.2, -0.85, 0);
  bar('h-right', 0.42, 3.2, 0.85, 0);
  bar('h-middle', 1.28, 0.42, 0, 0);
  merge('heli/pad/disc', [disc], padMat, pad);
  merge('heli/pad/marks', padMarks, markMat, pad);

  // Merge while every parent still sits at its local origin, then place the rotor pivots.
  const body = merge('heli/body/fuselage', bodyParts, bodyMat, root);
  merge('heli/body/dark', darkParts, darkMat, root);
  merge('heli/body/glass', glassParts, glassMat, root);
  merge('heli/rotor/main/blades', mainBlades, bladeMat, mainRotor);
  merge('heli/rotor/main/tips', mainTips, markMat, mainRotor);
  merge('heli/rotor/tail/blades', tailBlades, bladeMat, tailRotor);
  mainRotor.position.set(0, 3.18, -0.15);
  tailRotor.position.set(0.24, 2.42, 4.74);

  return {
    root,
    pad,
    body,
    mainRotor,
    tailRotor,
    dispose() {
      root.dispose(false, true);
      pad.dispose(false, true);
      for (const mat of [bodyMat, darkMat, glassMat, bladeMat, padMat, markMat, beaconMat]) {
        mat.dispose();
      }
    },
  };
}
