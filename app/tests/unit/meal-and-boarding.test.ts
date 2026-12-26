import { expect, test } from 'bun:test';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { parseCrowd, rigOf } from '../../src/render/avatars/crowd-data';
import {
  createCrowdPose,
  createCrowdRig,
  writeCrowdPose,
  BONE_FLOATS,
} from '../../src/render/avatars/crowd-pose';
import { parseClips, addMoves, hasClip } from '../../src/render/avatars/people-clips';
import { PLAYER_BODY_KEYS } from '../../src/render/avatars/player-wardrobe';
import { BONE, PEOPLE_BONES } from '../../src/render/avatars/people-bones';
import { tip, soup, lips, gripOf, bowlGrip } from '../../src/render/avatars/meal-grip';
import { healing, stock, FOODS } from '../../src/game/economy';
import { createHealth } from '../../src/game/health';
import { doorOf } from '../../src/traffic/car-doors';
import {
  clipOrigin,
  boardingClip,
  doorway,
  doorSpot,
  sceneYaw,
  handleTarget,
} from '../../src/drive/car-entry';
const read = (name: string) =>
  Bun.file(import.meta.dir + '/../../public/people/' + name + '.bin').bytes();
test('kiosks sell their advertised goods and food heals without reviving', () => {
  expect(
    stock('kiosk_a')
      .map(f => f.id)
      .sort(),
  ).toEqual(['bread', 'bun', 'sandwich']);
  expect(
    stock('kiosk_b')
      .map(f => f.id)
      .sort(),
  ).toEqual(['coffee', 'uzvar', 'water']);
  const hp = createHealth();
  for (const item of FOODS) {
    hp.damage(1);
    hp.heal(healing(item));
    expect(hp.value()).toBe(100);
  }
  hp.damage(100);
  hp.heal(20);
  expect(hp.value()).toBe(0);
});
test('the front approach and latch lie ahead of the nose, each profile has paired clips', async () => {
  const clips = parseClips(await read('moves'));
  const door = doorOf('microlino')!;
  expect(doorway(door, doorSpot(door, 0.85)).z).toBeLessThan(-1.26);
  expect(sceneYaw(door)).toBeCloseTo(-Math.PI / 2);
  for (const cabin of ['front', 'low', 'high', 'wing', 'truck'] as const) {
    for (const clip of ['car_enter', 'carjack_player', 'carjack_npc'] as const)
      expect(hasClip(clips, boardingClip({ ...door, cabin }, clip))).toBe(true);
  }
  expect(handleTarget(door, 1, 'car_enter', 0.55)?.left).toBe(false);
  expect(handleTarget(door, 1, 'car_enter', 3.1)?.left).toBe(true);
});
test('posed wrist reaches the soup and lips on every player rig', async () => {
  const clips = parseClips(await read('clips'));
  addMoves(clips, parseClips(await read('moves')));
  for (const body of PLAYER_BODY_KEYS) {
    const rig = createCrowdRig(
      rigOf(await parseCrowd(await read('player/' + body), MeshoptDecoder), 0),
      clips,
      body,
    );
    const p = createCrowdPose(),
      o = new Float32Array((PEOPLE_BONES.length + 2) * BONE_FLOATS);
    function point(i: number, delta: Vector3) {
      const a = i * BONE_FLOATS,
        q = Quaternion.FromArray(o, a);
      return Vector3.FromArray(rig.restPlace, 3 * i)
        .add(delta.scale(rig.hipM / 1.0254))
        .scale(o[a + 7]!)
        .applyRotationQuaternionInPlace(q)
        .add(Vector3.FromArray(o, a + 4));
    }
    const glass = gripOf(FOODS.find(item => item.id === 'coffee')!);
    const upright = [0.45, 1, 1.6].map(actS => {
      Object.assign(p, { act: 'drink', actS, actWeight: 1 });
      writeCrowdPose(rig, p, o, 0);
      const rotation = Quaternion.FromArray(o, BONE.hand_r * BONE_FLOATS).multiply(glass.turn);
      return Vector3.Up().applyRotationQuaternionInPlace(rotation).y;
    });
    expect(upright[0]!).toBeGreaterThan(0.96);
    expect(upright[1]!).toBeLessThan(upright[0]!);
    expect(upright[2]!).toBeLessThan(0.65);
    for (const [act, t] of [
      ['drink', 1],
      ['drink', 1.6],
      ['eat_bite', 1],
      ['eat_bowl', 0.62],
      ['eat_bowl', 1.2],
    ] as const) {
      Object.assign(p, { act, actWeight: 1, actS: t });
      writeCrowdPose(rig, p, o, 0);
      if (act === 'eat_bowl') {
        const q = Quaternion.FromArray(o, BONE.hand_l * BONE_FLOATS).multiply(bowlGrip.turn);
        expect(Vector3.Up().applyRotationQuaternionInPlace(q).y).toBeGreaterThan(0.96);
      }
      const target = t === 0.62 ? point(BONE.hand_l, soup) : point(BONE.head, lips[body]);
      expect(Vector3.Distance(point(BONE.hand_r, tip[act]), target)).toBeLessThan(0.012);
    }
  }
});

test('exiting reverses the correct clip, closes the door and preserves an interrupted teleport', async () => {
  const { exitScene } = await import('../../src/app/car-exit');
  const car = { x: 8, y: 2, z: 10, yaw: 0.4 } as import('../../src/drive/car-fleet').FleetCar;
  for (const model of ['jetta', 'microlino', 'smart', 'jimny', 'hero/cybertruck']) {
    const door = doorOf(model)!;
    let at = { x: 0, z: 0 };
    const angles: number[] = [];
    const moments: { timeS: number; clip: string }[] = [];
    const s = {
      look: { body: 'youth' },
      onFoot: () => true,
      impacts: { kind: () => null },
      snapToWalker() {},
      playerCamera: {
        setScene() {},
        body: {
          placeIn: () => ({ x: 1.3 }),
          hold(moment: { timeS: number; clip: string } | null) {
            if (moment) moments.push(moment);
          },
        },
      },
      walker: {
        get: () => at,
        place(x: number, z: number) {
          at = { x, z };
        },
      },
      fleet: {
        setDoor(_: unknown, angle: number) {
          angles.push(angle);
        },
      },
    } as unknown as import('../../src/app/session').Session;
    const exit = exitScene(s, door, car);
    at = exit.landing;
    exit.play(car);
    for (let i = 0; i < 90 && s.stage; i++) s.stage.step(1 / 30);
    expect(s.stage).toBeNull();
    expect(at).toEqual(exit.landing);
    expect(Math.max(...angles)).toBeGreaterThan(1);
    expect(angles.at(-1)).toBe(0);
    expect(moments[0]!.clip).toBe(boardingClip(door, 'car_enter'));
    expect(moments[0]!.timeS).toBeGreaterThan(moments.at(-1)!.timeS);
    exit.play(car);
    s.stage?.step(0.5);
    at = { x: 100, z: 200 };
    s.stage?.step(0.1);
    expect(at).toEqual({ x: 100, z: 200 });
    expect(angles.at(-1)).toBe(0);
  }
});

test('each Microlino foot goes through the front opening above the sill, between the wheels', async () => {
  const door = doorOf('microlino')!;
  const clips = parseClips(await read('clips'));
  addMoves(clips, parseClips(await read('moves')));
  for (const body of ['youth', 'girl13']) {
    const rig = createCrowdRig(
      rigOf(await parseCrowd(await read('player/' + body), MeshoptDecoder), 0),
      clips,
    );
    const pose = createCrowdPose();
    pose.act = 'car_enter_front';
    pose.actWeight = 1;
    pose.scale = 1.6 / 1.66;
    const rows = new Float32Array((PEOPLE_BONES.length + 2) * BONE_FLOATS);
    const origin = clipOrigin(door, (rig.hipM * pose.scale) / 1.035);
    const crossed = new Set<number>();
    for (let i = 0; i < 48; i++) {
      pose.actS = 1.65 + i / 30;
      writeCrowdPose(rig, pose, rows, 0);
      for (const bone of [BONE.foot_l, BONE.foot_r]) {
        const a = bone * BONE_FLOATS;
        const ankle = Vector3.FromArray(rig.restPlace, 3 * bone)
          .scale(rows[a + 7]!)
          .applyRotationQuaternionInPlace(Quaternion.FromArray(rows, a))
          .add(Vector3.FromArray(rows, a + 4));
        const car = doorway(door, { x: origin.x - ankle.x, z: origin.z - ankle.z });
        if (car.z < -1.32 || car.z > -1.06) continue;
        expect(Math.abs(car.x)).toBeLessThan(0.49);
        expect(ankle.y).toBeGreaterThan(door.sill + 0.07);
        crossed.add(bone);
      }
    }
    expect(crossed.size).toBe(2);
  }
});
