import { afterEach, describe, expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Viewport } from '@babylonjs/core/Maths/math.viewport';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import type { Issue } from '../../src/build/issues';
import {
  ANCHOR_LIFT_M,
  ISSUE_MARKERS_MESH_NAME,
  IssueMarkers,
} from '../../src/build/issue-markers';
import { HEAD_RADIUS_PX, HEAD_Y_R } from '../../src/build/issue-markers-shader';
import {
  FAN_STEP_R,
  MARKER_STYLE,
  MAX_MARKERS,
  layoutMarkers,
} from '../../src/build/issue-markers-style';

const RECT = { left: 100, top: 50, width: 512, height: 256 };
const GROUND_M = 3;

const ISSUES: Issue[] = [
  { id: 'b/1', kind: 'building-road', at: [10, 20], other: 'osm/1' },
  // Same building against a second road: same pin.
  { id: 'b/1', kind: 'building-road', at: [10, 20], other: 'osm/2' },
  { id: 't/1', kind: 'tree-road', at: [-30, 5] },
  { id: 'r/9', kind: 'unknown-road', at: [0, 0] },
  { id: 'osm/3', kind: 'dead-end', at: [40, -10] },
];

let engine: NullEngine | undefined;
afterEach(() => engine?.dispose());

function setup(cameraY = 120) {
  engine = new NullEngine();
  const scene = new Scene(engine);
  const camera = new FreeCamera('cam', new Vector3(0, cameraY, -cameraY * 0.6), scene);
  camera.setTarget(Vector3.Zero());
  scene.activeCamera = camera;
  const markers = new IssueMarkers(scene, () => GROUND_M, { clientRect: () => RECT });
  const mesh = () => scene.getMeshByName(ISSUE_MARKERS_MESH_NAME) as Mesh | null;
  return { scene, camera, markers, mesh };
}

/** Client pixel of a world point the way the canvas shows it. */
function screenOf(scene: Scene, x: number, z: number) {
  const cam = scene.activeCamera!;
  const p = Vector3.Project(
    new Vector3(x, GROUND_M + ANCHOR_LIFT_M, z),
    Matrix.Identity(),
    cam.getViewMatrix().multiply(cam.getProjectionMatrix()),
    new Viewport(0, 0, RECT.width, RECT.height),
  );
  return { x: RECT.left + p.x, y: RECT.top + p.y };
}

function headOf(scene: Scene, x: number, z: number, fan = 0) {
  const a = screenOf(scene, x, z);
  return { x: a.x + fan * HEAD_RADIUS_PX, y: a.y - HEAD_Y_R * HEAD_RADIUS_PX };
}

describe('B4 issue markers: layout', () => {
  test('one pin per kind and spot; unplaced kinds stay in the list only', () => {
    const { spots, skipped } = layoutMarkers(ISSUES);
    expect(spots.map(s => s.issue.kind).sort()).toEqual(['building-road', 'dead-end', 'tree-road']);
    expect(skipped).toBe(2);
  });

  test('severe pins draw last; different kinds on one spot fan out symmetrically', () => {
    const { spots } = layoutMarkers([
      { id: 'z/1', kind: 'zone-overlap', at: [5, 5] },
      { id: 'b/2', kind: 'building-overlap', at: [5.1, 5] },
    ]);
    expect(spots.map(s => s.issue.kind)).toEqual(['zone-overlap', 'building-overlap']);
    expect(spots[0]!.fan).toBeCloseTo(FAN_STEP_R / 2);
    expect(spots[1]!.fan).toBeCloseTo(-FAN_STEP_R / 2);
  });

  test('every kind has a style; the list is capped', () => {
    for (const style of Object.values(MARKER_STYLE)) expect(style.fill).toHaveLength(3);
    const many: Issue[] = Array.from({ length: MAX_MARKERS + 10 }, (_, i) => ({
      id: `t/${i}`,
      kind: 'tree-road',
      at: [i * 2, 0],
    }));
    const { spots, skipped } = layoutMarkers(many);
    expect(spots).toHaveLength(MAX_MARKERS);
    expect(skipped).toBe(10);
  });
});

describe('B4 issue markers: layer', () => {
  test('off: stores the list and builds nothing', () => {
    const { markers, mesh } = setup();
    markers.setIssues(ISSUES);
    expect(mesh()).toBeNull();
    expect(markers.stats).toMatchObject({ enabled: false, issues: 5, rebuilds: 0, drawCalls: 0 });
    expect(markers.pick(0, 0)).toBeNull();
  });

  test('on: one mesh, one material, four vertices per pin, over all geometry', () => {
    const { scene, markers, mesh } = setup();
    markers.setIssues(ISSUES);
    markers.setEnabled(true);
    const m = mesh()!;
    expect(scene.meshes.filter(x => x.name.startsWith(ISSUE_MARKERS_MESH_NAME))).toHaveLength(1);
    expect(m.getTotalVertices()).toBe(4 * 3);
    expect(m.isEnabled()).toBe(true);
    expect(m.isPickable).toBe(false);
    expect(m.alwaysSelectAsActiveMesh).toBe(true);
    expect(m.material!.disableDepthWrite).toBe(true);
    expect(markers.stats).toMatchObject({ markers: 3, skipped: 2, rebuilds: 1, drawCalls: 1 });
    expect(() => scene.render()).not.toThrow();
  });

  test('toggling hides without rebuilding; same array is free; new data rebuilds', () => {
    const { markers, mesh } = setup();
    markers.setEnabled(true);
    markers.setIssues(ISSUES);
    markers.setEnabled(false);
    expect(mesh()!.isEnabled()).toBe(false);
    expect(markers.stats.drawCalls).toBe(0);
    markers.setEnabled(true);
    markers.setIssues(ISSUES);
    markers.update();
    expect(markers.stats.rebuilds).toBe(1);
    // Changes while hidden are applied once, on show.
    markers.setEnabled(false);
    markers.setIssues(ISSUES.slice(0, 1));
    markers.setIssues(ISSUES.slice(0, 3));
    expect(markers.stats.rebuilds).toBe(1);
    markers.setEnabled(true);
    expect(markers.stats).toMatchObject({ rebuilds: 2, markers: 2 });
    expect(mesh()!.getTotalVertices()).toBe(8);
  });

  test('clearing the list hides the mesh and stops picks', () => {
    const { scene, markers, mesh } = setup();
    markers.setEnabled(true);
    markers.setIssues(ISSUES);
    const head = headOf(scene, 10, 20);
    expect(markers.pick(head.x, head.y)?.id).toBe('b/1');
    markers.setIssues([]);
    expect(mesh()!.isEnabled()).toBe(false);
    expect(markers.stats).toMatchObject({ markers: 0, drawCalls: 0 });
    expect(markers.pick(head.x, head.y)).toBeNull();
  });

  test('pick hits the head by a constant pixel radius at any altitude or render scale', () => {
    for (const cameraY of [40, 600]) {
      const { scene, markers } = setup(cameraY);
      markers.setEnabled(true);
      // Alone: from 600 m the sample pins are a few pixels apart and would overlap.
      markers.setIssues([ISSUES[2]!]);
      const head = headOf(scene, -30, 5);
      expect(markers.pick(head.x + HEAD_RADIUS_PX + 2, head.y)?.kind).toBe('tree-road');
      expect(markers.pick(head.x + HEAD_RADIUS_PX + 12, head.y)).toBeNull();
      // Low quality renders fewer pixels; the CSS hit area stays the same.
      engine!.setHardwareScalingLevel(2);
      expect(markers.pick(head.x, head.y + HEAD_RADIUS_PX)?.kind).toBe('tree-road');
      engine!.dispose();
      engine = undefined;
    }
  });

  test('the stem and anchor count; fanned pins on one spot are told apart', () => {
    const { scene, markers } = setup();
    markers.setEnabled(true);
    markers.setIssues([
      { id: 'z/1', kind: 'zone-overlap', at: [5, 5] },
      { id: 'b/2', kind: 'building-overlap', at: [5, 5] },
    ]);
    const anchor = screenOf(scene, 5, 5);
    expect(markers.pick(anchor.x, anchor.y)).not.toBeNull();
    const left = headOf(scene, 5, 5, -FAN_STEP_R / 2);
    const right = headOf(scene, 5, 5, FAN_STEP_R / 2);
    expect(markers.pick(left.x, left.y)?.id).toBe('b/2');
    expect(markers.pick(right.x, right.y)?.id).toBe('z/1');
  });

  test('pins behind the camera are never picked', () => {
    const { scene, markers } = setup();
    markers.setEnabled(true);
    markers.setIssues([{ id: 't/9', kind: 'tree-road', at: [0, -5000] }]);
    const p = screenOf(scene, 0, -5000);
    expect(markers.pick(p.x, p.y)).toBeNull();
  });

  test('dispose removes the mesh and material and leaves the layer inert', () => {
    const { scene, markers, mesh } = setup();
    markers.setEnabled(true);
    markers.setIssues(ISSUES);
    const materials = scene.materials.length;
    markers.dispose();
    expect(mesh()).toBeNull();
    expect(scene.materials.length).toBe(materials - 1);
    expect(markers.stats).toMatchObject({ enabled: false, markers: 0, drawCalls: 0 });
    expect(markers.pick(0, 0)).toBeNull();
  });
});
