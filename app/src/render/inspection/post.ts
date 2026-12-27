import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import type { Lane } from '../../inspection/lane';
import { createBarrier, checkpointKit } from './barrier';
import { VAN_LENGTH_M, VAN_WIDTH_M, type Post, type Place } from '../../inspection/roadside';
import { BusDetails } from '../bus-details';
import { detailedMesh, type Colour } from '../bus-parts';
import { groundShades } from '../light/page-light-state';
import { bodyDriverId } from '../../traffic/car-cabin';
import type { CarDrivers } from '../../traffic/car-renderer';
import { vanCabin } from './van-cabin';
import { fieldMaterial } from '../army/field-material';
import { RADIUS_M, TRACK_M } from './van-fittings';
import { panelVan, WHEEL_Z } from './van';
import { BLACK, OLIVE, EDGE, LOW } from './van-fittings';

const WHITE: Colour = [0.951, 0.958, 0.941];
const STEEL: Colour = [0.401, 0.432, 0.479];
const TURQUOISE: Colour = [0.134, 0.887, 0.727];
const BLINK_S = 1.21;

function supplyKit() {
  const crate = new BusDetails();
  crate.boxes.push(
    [LOW, 0.71, 0.403, 0.487, 0, 0.251, 0],
    [OLIVE, 0.742, 0.114, 0.507, 0, 0.486, 0],
    [EDGE, 0.664, 0.033, 0.437, 0, 0.552, 0],
  );
  for (const s of [-1, 1]) {
    crate.boxes.push(
      [BLACK, 0.054, 0.524, 0.526, s * 0.251, 0.311, 0],
      [STEEL, 0.103, 0.124, 0.018, s * 0.251, 0.406, 0.273],
      [WHITE, 0.052, 0.214, 0.018, 0, 0.278, s * 0.248],
      [WHITE, 0.217, 0.051, 0.018, 0, 0.278, s * 0.248],
    );
  }
  crate.turn([0, 0, 0], [0, 1, 0], 28, [
    [0.791, 0.059, 0, TURQUOISE],
    [0.79, 0.088, 0, TURQUOISE],
    [0.737, 0.088, 1, TURQUOISE],
  ]);
  return crate.data();
}

export function createPostModel(scene: Scene, site: Post) {
  const { van, stop } = site;
  const kit = panelVan();
  const staticCount = kit.body.indices!.length;
  // Closed leaves belong to the same draw as the van. Split them only while loading.
  kit.body.merge([kit.doorL, kit.doorR], true);
  const body = detailedMesh(scene, 'inspection/van', kit.body);
  let doors: (typeof body)[] | null = null;
  body.material = fieldMaterial(scene);
  const wheels: { mesh: typeof body; side: number; z: number }[] = [];
  for (const side of [-1, 1]) {
    const tyre = detailedMesh(scene, 'inspection/tyre', side < 0 ? kit.left : kit.right);
    for (const z of WHEEL_Z) {
      const mesh = z < 0 ? tyre : tyre.clone('inspection/tyre');
      mesh.parent = body;
      mesh.position.set(side * TRACK_M, RADIUS_M, z);
      wheels.push({ mesh, side, z });
    }
  }
  body.position.set(van.x, van.y, van.z);
  body.rotation.set(van.pitch, van.yaw, van.roll);
  groundShades(scene)?.follow(body, { length: VAN_LENGTH_M, width: VAN_WIDTH_M, height: 1.95 });
  const light = detailedMesh(scene, 'inspection/lamps', kit.lamps);
  const bulbs = new StandardMaterial('inspection/lighting', scene);
  bulbs.backFaceCulling = false;
  light.material = bulbs;
  light.parent = body;
  const amber = detailedMesh(scene, 'inspection/indicators', kit.indicators);
  amber.parent = body;
  const blinker = new StandardMaterial('inspection/amber', scene);
  amber.material = blinker;
  blinker.backFaceCulling = false;
  detailedMesh(scene, 'inspection/windows', kit.glass, true).parent = body;
  const kitGate = site.opposite && checkpointKit();
  const front = kitGate && createBarrier(scene, stop, kitGate);
  const reverse = site.opposite && kitGate && createBarrier(scene, site.opposite.stop, kitGate);
  let supply: typeof body | undefined;
  let opened = 0;
  let lastYaw = van.yaw;
  const cabin = vanCabin(scene, body);
  const driver: CarDrivers = (eye, visit) => {
    if (Math.hypot(body.position.x - eye.x, body.position.z - eye.z) > 22 || !body.isEnabled())
      return;
    visit(
      bodyDriverId(body.uniqueId),
      body.computeWorldMatrix(true),
      cabin.seat,
      cabin.angle,
      'field',
    );
  };
  let gone = false;
  function withdraw() {
    if (gone) return;
    gone = true;
    body.dispose();
    front?.dispose();
    reverse?.dispose();
    blinker.dispose();
    bulbs.dispose();
  }
  return {
    driver,
    withdraw,
    load(open: number) {
      if (!doors && open <= 0) return;
      doors ??= [-1, 1].map(side => {
        const mesh = detailedMesh(scene, 'inspection/rear-door', side < 0 ? kit.doorL : kit.doorR);
        mesh.material = body.material;
        mesh.setPivotPoint(new Vector3(side * 0.77, 0, 2.431));
        mesh.parent = body;
        return mesh;
      });
      body.subMeshes[0]!.indexCount = open > 0 ? staticCount : body.getTotalIndices();
      doors.forEach((mesh, i) => {
        mesh.setEnabled(open > 0);
        mesh.rotation.y = (i === 0 ? -1 : 1) * open * 1.86;
      });
    },
    /** Release the street while the officers respond to a refusal. */
    release(dt: number) {
      if (!front || !reverse || opened >= 1) return;
      opened = Math.min(1, opened + dt / 1.15);
      const light = opened < 1 ? 'amber' : 'green';
      const lift = opened * opened * (3 - 2 * opened);
      front.show({ lift, light });
      reverse.show({ lift, light });
    },
    move(at: Place, pitch: number, roll: number, travel: number, steer: number, lean: number) {
      body.position.set(at.x, at.y, at.z);
      body.rotation.set(pitch, at.yaw, roll + lean);
      const turn = Math.atan2(Math.sin(at.yaw - lastYaw), Math.cos(at.yaw - lastYaw));
      lastYaw = at.yaw;
      cabin.steer(steer);
      for (const { mesh, side, z } of wheels) {
        mesh.rotation.x -= (travel + turn * TRACK_M * side) / RADIUS_M;
        mesh.rotation.y = z < 0 ? steer : 0;
        mesh.position.y = RADIUS_M - lean * side * TRACK_M;
      }
    },
    display(
      time: number,
      dark: boolean,
      drop: Place | null,
      lanes: { outbound: Lane; inbound: Lane } | null,
    ) {
      if (!gone) {
        const blend = dark ? 1 : 0.24;
        const signal = time % BLINK_S < 0.44 ? 2.4 : 0.08;
        blinker.emissiveColor.set(signal, signal * 0.55, 0.045);
        bulbs.emissiveColor.set(blend, blend * 0.98, blend * 0.88);
        if (lanes) {
          front?.show(lanes.outbound);
          reverse?.show(lanes.inbound);
        }
      }
      if (drop) {
        if (!supply) {
          supply = detailedMesh(scene, 'inspection/supplies', supplyKit());
          groundShades(scene)?.follow(supply, { width: 0.78, length: 0.6, height: 0.56 });
        }
        supply.setEnabled(true);
        supply.position.set(drop.x, drop.y, drop.z);
        supply.rotation.y = drop.yaw;
      } else supply?.setEnabled(false);
    },
    dispose() {
      withdraw();
      supply?.dispose();
    },
  };
}
