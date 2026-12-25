// Small mesh makers for the helicopter: painted primitives, tubes, lofted bodies and merging.
// Everything is coloured by vertex colours, so one material serves many parts.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Material } from '@babylonjs/core/Materials/material';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';

export type Rgb = readonly [number, number, number];
export type Point = readonly [number, number, number];

export function paint(mesh: Mesh, colour: Rgb, alpha = 1): Mesh {
  const count = mesh.getTotalVertices();
  const colours = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) colours.set([...colour, alpha], i * 4);
  mesh.setVerticesData(VertexBuffer.ColorKind, colours);
  return mesh;
}

/** A tube through the points, closed at both ends. */
export function tube(
  scene: Scene,
  points: readonly Point[],
  radius: number,
  colour: Rgb,
  sides = 5,
): Mesh {
  const path = points.map(([x, y, z]) => new Vector3(x, y, z));
  return paint(
    MeshBuilder.CreateTube(
      'heli/tube',
      { path, radius, tessellation: sides, cap: Mesh.CAP_ALL },
      scene,
    ),
    colour,
  );
}

export function box(scene: Scene, size: Point, at: Point, colour: Rgb): Mesh {
  const mesh = MeshBuilder.CreateBox(
    'heli/box',
    { width: size[0], height: size[1], depth: size[2] },
    scene,
  );
  mesh.position.set(...at);
  return paint(mesh, colour);
}

/** An ellipsoid with the three diameters of `size`. */
export function ball(scene: Scene, size: Point, at: Point, colour: Rgb, segments = 6): Mesh {
  const mesh = MeshBuilder.CreateSphere(
    'heli/ball',
    { diameterX: size[0], diameterY: size[1], diameterZ: size[2], segments },
    scene,
  );
  mesh.position.set(...at);
  return paint(mesh, colour);
}

/** A mesh from triangles; normals are computed, so shared points shade smooth. */
export function custom(
  scene: Scene,
  positions: readonly number[],
  indices: readonly number[],
  colours: readonly number[],
): Mesh {
  const mesh = new Mesh('heli/custom', scene);
  const data = new VertexData();
  const normals: number[] = [];
  VertexData.ComputeNormals(positions as number[], indices as number[], normals);
  data.positions = positions as number[];
  data.indices = indices as number[];
  data.normals = normals;
  data.colors = colours as number[];
  data.uvs = new Array<number>((positions.length / 3) * 2).fill(0);
  data.applyToMesh(mesh);
  return mesh;
}

/** A flat plate of thickness `thick` along x with the outline given as [y, z] points (convex). */
export function plate(
  scene: Scene,
  outline: readonly (readonly [number, number])[],
  x: number,
  thick: number,
  colour: Rgb,
): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const colours: number[] = [];
  const n = outline.length;
  const corner = (side: number, i: number): void => {
    const [y, z] = outline[i]!;
    positions.push(x + (side * thick) / 2, y, z);
    colours.push(...colour, 1);
  };
  // Own vertices per face keep the edges sharp.
  for (const side of [-1, 1]) {
    const start = positions.length / 3;
    for (let i = 0; i < n; i++) corner(side, i);
    for (let i = 1; i + 1 < n; i++) indices.push(start, start + i, start + i + 1);
  }
  for (let i = 0; i < n; i++) {
    const start = positions.length / 3;
    const j = (i + 1) % n;
    corner(-1, i);
    corner(1, i);
    corner(1, j);
    corner(-1, j);
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  const mesh = custom(scene, positions, indices, colours);
  mesh.material = null;
  return mesh;
}

/** Joins the parts into one mesh of one material; it then takes one draw call. */
export function merge(
  name: string,
  parts: readonly Mesh[],
  material: Material,
  parent: TransformNode,
): Mesh {
  const merged = Mesh.MergeMeshes([...parts], true, true);
  if (!merged) throw new Error(`${name} could not be merged`);
  merged.name = name;
  merged.material = material;
  merged.parent = parent;
  merged.isPickable = false;
  merged.useVertexColors = true;
  return merged;
}
