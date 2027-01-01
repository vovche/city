import { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { groundShades } from '../../render/light/page-light-state';
import {
  archBand,
  CROWN,
  FACE,
  frame,
  grainFaces,
  leafPose,
  lining,
  panels,
  PLANK_FACE,
  planks,
  rect,
  type Point,
  type Side,
} from './leaf-shape';
import { FLOOR_Y, LEAF, OPENING, WICKET } from './plan';

const IRON = Color3.FromHexString('#26231f');
const GROOVE = Color3.FromHexString('#301d10');
const OAK = Color3.FromHexString('#5a4838').scale(1 / 0.6);
const WICKET_RAD = (95 * Math.PI) / 180;
const NORTH = -1;
const SOUTH = 1;

/** All the prisms of one material about one hinge. Depth increases towards town. */
class Batch {
  private positions: number[] = [];
  private indices: number[] = [];
  private colours: number[] = [];
  private uvs: number[] = [];

  constructor(
    private side: Side,
    private pivot: number,
  ) {}

  prism(outline: Point[], back: number, front: number, colour: Color3, grain?: number) {
    const vertex = ([x, y]: Point, depth: number, u: number, v: number) => {
      this.positions.push(depth, y, this.side * (x - this.pivot));
      if (grain !== undefined) this.uvs.push(u, v);
      this.colours.push(colour.r, colour.g, colour.b, 1);
    };
    // Mapping seam distance to +z reverses the winding of the southern leaf.
    const tri = (a: number, b: number, c: number) => {
      if (this.side === SOUTH) this.indices.push(a, c, b);
      else this.indices.push(a, b, c);
    };
    const cos = Math.cos(grain ?? 0);
    const sin = Math.sin(grain ?? 0);
    const faces = grain === undefined ? [outline] : grainFaces(outline, grain);
    const offset = (this.positions.length * 0.013) % 1;
    for (const [half, face] of faces.entries()) {
      const across = face.map(([x, y]) => y * cos - x * sin);
      const u = 0.052 + half / 9 - (Math.min(...across) + Math.max(...across)) / 2;
      for (const depth of [front, back]) {
        const start = this.positions.length / 3;
        for (const [i, point] of face.entries()) {
          vertex(point, depth, u + across[i]!, offset + point[0] * cos + point[1] * sin);
          if (i < 2) continue;
          if (depth === front) tri(start, start + i - 1, start + i);
          else tri(start, start + i, start + i - 1);
        }
      }
    }
    // Duplicate the rim so the normals stay sharp along the grooves.
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i]!;
      const b = outline[(i + 1) % outline.length]!;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const start = this.positions.length / 3;
      vertex(a, back, back + 0.052, 0);
      vertex(b, back, back + 0.052, length);
      vertex(b, front, front + 0.052, length);
      vertex(a, front, front + 0.052, 0);
      tri(start, start + 1, start + 2);
      tri(start, start + 2, start + 3);
    }
  }

  mesh(name: string, material: StandardMaterial) {
    const data = new VertexData();
    data.positions = this.positions;
    data.indices = this.indices;
    data.colors = this.colours;
    if (material.diffuseTexture) data.uvs = this.uvs;
    const normals: number[] = [];
    VertexData.ComputeNormals(this.positions, this.indices, normals, {
      useRightHandedSystem: true,
    });
    data.normals = normals;
    const mesh = new Mesh('castle-gate/' + name, material.getScene());
    mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
    data.applyToMesh(mesh);
    mesh.material = material;
    mesh.isPickable = false;
    return mesh;
  }
}

function timber(wood: Batch, trim: Batch, wicket: boolean) {
  for (const { outline, back, front, grain, tone } of frame(wicket))
    wood.prism(outline, back, front, OAK.scale(tone), grain);
  if (!wicket) for (const chord of archBand()) trim.prism(chord, -FACE - 0.008, -FACE, IRON);
  let index = wicket ? 50 : 0;
  for (const panel of panels(wicket)) {
    // A dark tongue inside the grooves keeps daylight from leaking through.
    trim.prism(panel.outline, -0.025, 0.025, GROOVE);
    for (const board of planks(panel)) {
      const tone = 0.9 + ((index++ * 37) % 101) / 500;
      wood.prism(board, -PLANK_FACE, PLANK_FACE, OAK.scale(tone), (panel.slope * Math.PI) / 4);
    }
    for (const [i, board] of lining(panel.outline).entries()) {
      const tone = 1.05 + ((i * 53) % 17) / 90;
      wood.prism(board, -PLANK_FACE - 0.012, -PLANK_FACE, OAK.scale(tone), Math.PI / 2);
    }
  }
}

function straps(trim: Batch, wicket: boolean) {
  const x = wicket ? WICKET.to : LEAF.hinge;
  const tip = x - (wicket ? 0.33 : 0.46);
  const half = wicket ? 0.026 : 0.035;
  for (const y of wicket ? [0.48, WICKET.height - 0.26] : [0.55, 3.14]) {
    trim.prism(
      [
        [tip, y],
        [tip + 0.05, y - half],
        [x, y - half],
        [x, y + half],
        [tip + 0.05, y + half],
      ],
      PLANK_FACE,
      FACE + 0.007,
      IRON,
    );
    trim.prism(rect(x - 0.035, x, y - 0.067, y + 0.067), FACE, FACE + 0.009, IRON);
    for (const at of [tip + 0.065, x - 0.1])
      trim.prism(
        rect(at - 0.009, at + 0.009, y - 0.009, y + 0.009),
        FACE + 0.007,
        FACE + 0.009,
        IRON.scale(1.7),
      );
  }
}

function joints(trim: Batch, side: Side) {
  const { from, to, height } = WICKET;
  const gap = 0.006;
  const joint = (shape: Point[]) => trim.prism(shape, -FACE - 0.001, FACE + 0.001, GROOVE);
  joint(rect(from, from + gap, LEAF.foot, height - gap));
  joint(rect(to - gap, to, LEAF.foot, height - gap));
  joint(rect(from, to, height - gap, height));
  if (side === SOUTH) joint(rect(-gap, gap, LEAF.foot, CROWN));
}

function wicketIron(trim: Batch, side: Side) {
  const x = WICKET.from + 0.23;
  const eye = 1.62;
  const handle = 1.05;
  for (const face of [-1, 1]) {
    const plate = (points: Point[], low: number, high: number, colour = IRON) =>
      trim.prism(points, face > 0 ? low : -high, face > 0 ? high : -low, colour);
    const square = (r: number) => rect(x - r, x + r, eye - r, eye + r);
    plate(square(0.071), PLANK_FACE, 0.057, IRON.scale(1.7));
    plate(square(0.06), 0.057, 0.059, IRON.scale(0.35));
    if (side === SOUTH) continue;
    plate(rect(x - 0.034, x + 0.034, handle + 0.02, handle + 0.12), PLANK_FACE, 0.055);
    plate(rect(x - 0.016, x + 0.016, handle + 0.058, handle + 0.082), 0.055, 0.096);
    const ring = (i: number, r: number): Point => {
      const a = (i * Math.PI) / 10;
      return [x + r * Math.cos(a), handle + r * Math.sin(a)];
    };
    for (let i = 0; i < 20; i++)
      plate([ring(i, 0.061), ring(i, 0.079), ring(i + 1, 0.079), ring(i + 1, 0.061)], 0.075, 0.093);
  }
}

function notices(trim: Batch) {
  const paper = Color3.FromHexString('#f8f6ec');
  const edge = WICKET.to - 0.17;
  trim.prism(rect(edge - 0.33, edge - 0.18, 1.32, 1.53), PLANK_FACE, 0.048, paper);
  trim.prism(rect(edge - 0.15, edge, 1.35, 1.56), PLANK_FACE, 0.048, paper);
  const sign: Point[] = [];
  const centre = (WICKET.to + LEAF.hinge) / 2;
  for (let i = 0; i < 16; i++) {
    const angle = ((Math.floor(i / 4) + (i % 4) / 3) * Math.PI) / 2;
    const x = centre + (i < 4 || i >= 12 ? 0.125 : -0.125);
    sign.push([x + 0.025 * Math.cos(angle), (i < 8 ? 1.57 : 1.43) + 0.025 * Math.sin(angle)]);
  }
  trim.prism(sign, PLANK_FACE, 0.055, Color3.FromHexString('#302e2b'));
  const red = Color3.FromHexString('#a8322c');
  for (const y of [1.24, 1.1])
    trim.prism(rect(centre - 0.1, centre + 0.1, y, y + 0.11), PLANK_FACE, 0.05, red);
}

export interface GateLeaves {
  /** Each 0 (shut) … 1 (open). */
  set(leaves: number, wicket: number): void;
  dispose(): void;
}

export function createGateLeaves(scene: Scene): GateLeaves {
  const wood = new StandardMaterial('castle-gate/wood', scene);
  const trim = new StandardMaterial('castle-gate/trim', scene);
  wood.specularColor = trim.specularColor = Color3.Black();
  const scan = new Texture('/assets/surfaces/wood_planks-small.webp', scene);
  scan.anisotropicFilteringLevel = 4;
  wood.diffuseTexture = scan;

  function part(name: string, side: Side, small = false) {
    const pivot = small ? WICKET.to : LEAF.hinge;
    const boards = new Batch(side, pivot);
    const details = new Batch(side, pivot);
    if (!small) {
      timber(boards, details, false);
      straps(details, false);
    }
    if (small || side === SOUTH) {
      timber(boards, details, true);
      straps(details, true);
      joints(details, side);
      wicketIron(details, side);
      if (side === SOUTH) notices(details);
    }
    const mesh = boards.mesh(name, wood);
    details.mesh(name + '/trim', trim).parent = mesh;
    if (!small) {
      const { x, z, yaw } = leafPose(side, 0);
      mesh.position.set(x, FLOOR_Y, z);
      mesh.rotation.y = yaw;
      groundShades(scene)?.follow(mesh, {
        width: LEAF.thickness,
        length: LEAF.hinge,
        height: OPENING.height,
        centre: [0, (-side * LEAF.hinge) / 2],
      });
    }
    return mesh;
  }

  const south = part('south', SOUTH);
  const north = part('north', NORTH);
  const door = part('wicket', NORTH, true);
  door.parent = north;
  door.position.z = LEAF.hinge - WICKET.to;
  return {
    set(leaves, wicket) {
      south.rotation.y = leafPose(SOUTH, leaves).yaw;
      north.rotation.y = leafPose(NORTH, leaves).yaw;
      door.rotation.y = -wicket * WICKET_RAD;
    },
    dispose() {
      south.dispose();
      north.dispose();
      wood.dispose();
      trim.dispose();
      scan.dispose();
    },
  };
}
