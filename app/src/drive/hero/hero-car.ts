// Hero cars for the player-drivable fleet: a sculpted body mesh (one sub-mesh per material slot),
// four rolling/steering wheels and a soft contact shadow, all children of the body so the fleet
// poses and disposes one mesh. Geometry is built once per body kind and reused.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { CAR_PAINTS, carVertexData, type CarKind } from '../../traffic/car-model';
import type { DriveMotion } from '../drive';
import { HeroBuilder } from './hero-builder';
import { buildShell } from './hero-body';
import { addHeroDetails } from './hero-details';
import { createHeroMaterials } from './hero-materials';
import { HERO_SPECS, type HeroSpec } from './hero-spec';
import { createHeroSurface } from './hero-surface';
import { addCaliper, buildWheel } from './hero-wheel';

/** Larger jumps between poses are teleports (park, board): the wheels do not spin for them. */
const TELEPORT_M = 3;
const MAX_STEER_RAD = 0.5;
/** Per-pose smoothing of the steering angle (0…1). */
const STEER_FOLLOW = 0.3;
const MIN_STEER_TRAVEL_M = 0.02;
const SHADOW_LIFT_M = 0.02;
const SHADOW_ALPHA = 0.62;
const SHADOW_RINGS = 6;
/** Beyond this camera distance a left-parked hero car swaps to the low-poly traffic body. */
const LOD_DISTANCE_M = 70;

/** Front wheels of the driven car, rad, + = left: with the steering, in a drift along the travel. */
export function frontWheelAngle({ steer, slide, slipAngle }: DriveMotion): number {
  const angle = -steer * MAX_STEER_RAD * (1 - slide) - slipAngle * slide;
  return Math.min(Math.max(angle, -MAX_STEER_RAD), MAX_STEER_RAD);
}

export interface HeroGeometry {
  body: HeroBuilder;
  wheel: HeroBuilder;
  shadow: VertexData;
  spec: HeroSpec;
}

const geometryCache = new Map<CarKind, HeroGeometry>();

/** Pure geometry of one hero body kind (cached). */
export function heroGeometry(kind: CarKind): HeroGeometry {
  const cached = geometryCache.get(kind);
  if (cached) return cached;
  const spec = HERO_SPECS[kind];
  const surface = createHeroSurface(spec);
  const body = new HeroBuilder();
  buildShell(body, surface);
  addHeroDetails(body, surface);
  const size = { radius: spec.wheelRadius, width: spec.tyreWidth };
  for (const side of [-1, 1]) {
    for (const z of spec.archZ)
      addCaliper(body, size, [side * spec.trackHalf, spec.wheelRadius, z], side);
  }
  const geometry: HeroGeometry = {
    body,
    wheel: buildWheel(size),
    shadow: shadowData(spec),
    spec,
  };
  geometryCache.set(kind, geometry);
  return geometry;
}

/** Concatenates slot groups into one vertex buffer with a sub-mesh per non-empty slot. */
function applyBuilder(builder: HeroBuilder, mesh: Mesh): void {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const ranges: { slot: number; start: number; count: number }[] = [];
  builder.groups.forEach((group, slot) => {
    if (group.indices.length === 0) return;
    const base = positions.length / 3;
    const start = indices.length;
    for (const index of group.indices) indices.push(index + base);
    for (const value of group.positions) positions.push(value);
    for (const value of group.normals) normals.push(value);
    ranges.push({ slot, start, count: group.indices.length });
  });
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.indices = indices;
  data.applyToMesh(mesh);
  mesh.subMeshes = [];
  const vertices = positions.length / 3;
  for (const range of ranges) {
    new SubMesh(range.slot, 0, vertices, range.start, range.count, mesh);
  }
}

/** Rounded-rectangle contact shadow: rings fading from the centre (vertex alpha). */
function shadowData(spec: HeroSpec): VertexData {
  const halfL = (spec.tailZ - spec.noseZ) / 2 + 0.18;
  const halfW = maxHalfWidth(spec) + 0.2;
  const around = 32;
  const positions: number[] = [0, SHADOW_LIFT_M, (spec.noseZ + spec.tailZ) / 2];
  const colors: number[] = [0, 0, 0, SHADOW_ALPHA];
  const indices: number[] = [];
  for (let ring = 1; ring <= SHADOW_RINGS; ring++) {
    const t = ring / SHADOW_RINGS;
    const alpha = SHADOW_ALPHA * (1 - t) ** 1.6;
    for (let i = 0; i < around; i++) {
      const phi = (2 * Math.PI * i) / around;
      // Superellipse: a squarish blob under the box of the car.
      const c = Math.cos(phi);
      const s = Math.sin(phi);
      const x = Math.sign(s) * Math.abs(s) ** 0.45 * halfW * (0.55 + 0.45 * t);
      const z = Math.sign(c) * Math.abs(c) ** 0.45 * halfL * (0.6 + 0.4 * t);
      positions.push(x, SHADOW_LIFT_M, z + (spec.noseZ + spec.tailZ) / 2);
      colors.push(0, 0, 0, alpha);
    }
  }
  for (let i = 0; i < around; i++) indices.push(0, 1 + ((i + 1) % around), 1 + i);
  for (let ring = 1; ring < SHADOW_RINGS; ring++) {
    const a = 1 + (ring - 1) * around;
    const b = 1 + ring * around;
    for (let i = 0; i < around; i++) {
      const j = (i + 1) % around;
      indices.push(a + i, b + j, b + i, a + i, a + j, b + j);
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.colors = colors;
  data.indices = indices;
  data.normals = positions.map((_, i) => (i % 3 === 1 ? 1 : 0));
  return data;
}

function maxHalfWidth(spec: HeroSpec): number {
  return Math.max(...spec.halfWidth.map(k => k[1]));
}

interface HeroRig {
  hubs: TransformNode[];
  wheels: Mesh[];
  sides: number[];
  front: boolean[];
  radius: number;
  wheelbase: number;
  roll: number;
  steer: number;
  x: number;
  z: number;
  yaw: number;
  posed: boolean;
}

export interface HeroCars {
  create(kind: CarKind, paint: number): Mesh;
  /** Places a hero car (y = ground contact) and rolls/steers its wheels by the move. */
  setPose(mesh: Mesh, x: number, y: number, z: number, yaw: number, wheels?: number): void;
  dispose(): void;
}

export function createHeroCars(scene: Scene): HeroCars {
  const materials = createHeroMaterials(scene);
  const rigs = new WeakMap<Mesh, HeroRig>();
  const shadowMaterial = new StandardMaterial('hero-car/shadow', scene);
  shadowMaterial.diffuseColor = Color3.Black();
  shadowMaterial.specularColor = Color3.Black();
  shadowMaterial.disableLighting = true;
  shadowMaterial.alpha = 0.999; // vertex alpha needs the blended pass
  shadowMaterial.backFaceCulling = false;
  const lowMaterials = new Map<number, StandardMaterial>();
  const lowMaterial = (paint: number): StandardMaterial => {
    const slot = ((paint % CAR_PAINTS.length) + CAR_PAINTS.length) % CAR_PAINTS.length;
    let material = lowMaterials.get(slot);
    if (!material) {
      // The traffic body is vertex-coloured as tints of white paint.
      material = new StandardMaterial(`hero-car/low-${slot}`, scene);
      material.diffuseColor = CAR_PAINTS[slot]!.clone();
      material.specularColor = new Color3(0.1, 0.1, 0.1);
      lowMaterials.set(slot, material);
    }
    return material;
  };

  return {
    create(kind, paint) {
      const geometry = heroGeometry(kind);
      const { spec } = geometry;
      const multi = materials.forPaint(paint);
      const body = new Mesh(`hero-car/${kind}-${paint}`, scene);
      applyBuilder(geometry.body, body);
      body.material = multi;
      body.isPickable = false;
      const rig: HeroRig = {
        hubs: [],
        wheels: [],
        sides: [],
        front: [],
        radius: spec.wheelRadius,
        wheelbase: spec.archZ[1] - spec.archZ[0],
        roll: 0,
        steer: 0,
        x: 0,
        z: 0,
        yaw: 0,
        posed: false,
      };
      spec.archZ.forEach((z, axle) => {
        for (const side of [-1, 1]) {
          const hub = new TransformNode(`${body.name}/hub`, scene);
          hub.parent = body;
          hub.position.set(side * spec.trackHalf, spec.wheelRadius, z);
          const wheel = new Mesh(`${body.name}/wheel`, scene);
          applyBuilder(geometry.wheel, wheel);
          wheel.material = multi;
          wheel.isPickable = false;
          wheel.parent = hub;
          wheel.rotation.y = side > 0 ? 0 : Math.PI;
          rig.hubs.push(hub);
          rig.wheels.push(wheel);
          rig.sides.push(side);
          rig.front.push(axle === 0);
        }
      });
      const low = new Mesh(`${body.name}/low`, scene);
      carVertexData(kind).applyToMesh(low);
      low.material = lowMaterial(paint);
      low.isPickable = false;
      low.parent = body;
      body.addLODLevel(LOD_DISTANCE_M, low);
      for (const wheel of rig.wheels) wheel.addLODLevel(LOD_DISTANCE_M, null);
      const shadow = new Mesh(`${body.name}/shadow`, scene);
      geometry.shadow.applyToMesh(shadow);
      shadow.hasVertexAlpha = true;
      shadow.material = shadowMaterial;
      shadow.isPickable = false;
      shadow.parent = body;
      rigs.set(body, rig);
      return body;
    },
    setPose(mesh, x, y, z, yaw, wheels) {
      mesh.position.set(x, y, z);
      mesh.rotation.y = yaw;
      const rig = rigs.get(mesh);
      if (!rig) return;
      const dx = x - rig.x;
      const dz = z - rig.z;
      // Nose at −z locally: forward = (−sin yaw, −cos yaw).
      const travel = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
      if (rig.posed && Math.hypot(dx, dz) < TELEPORT_M) {
        rig.roll -= travel / rig.radius;
        if (wheels !== undefined) rig.steer = wheels;
        else if (Math.abs(travel) > MIN_STEER_TRAVEL_M) {
          let dyaw = yaw - rig.yaw;
          dyaw -= Math.round(dyaw / (2 * Math.PI)) * 2 * Math.PI;
          const target = Math.atan((dyaw / travel) * rig.wheelbase);
          const clamped = Math.min(Math.max(target, -MAX_STEER_RAD), MAX_STEER_RAD);
          rig.steer += (clamped - rig.steer) * STEER_FOLLOW;
        }
      }
      rig.x = x;
      rig.z = z;
      rig.yaw = yaw;
      rig.posed = true;
      for (let i = 0; i < rig.wheels.length; i++) {
        rig.wheels[i]!.rotation.x = rig.roll * rig.sides[i]!;
        if (rig.front[i]) rig.hubs[i]!.rotation.y = rig.steer;
      }
    },
    dispose() {
      materials.dispose();
      shadowMaterial.dispose();
      for (const material of lowMaterials.values()) material.dispose();
      lowMaterials.clear();
    },
  };
}
