// The bicycle and the scooter: the ridden one with its rider, and those that wait nearby.
import { placeBody } from '../camera/player-knockdown';
import { createPlayerFigure } from '../render/avatars/player-figure';
import { DEFAULT_LOOK, type PlayerLook } from '../render/avatars/player-look';
import { MAN_HIP_M, RIDE_CLIPS } from '../app/rides';
import { createRideModel, loadRideShape } from '../render/ride-mesh';
import { RIDE_KINDS, type RideKind } from '../drive/ride-spots';
import { metres, NEAR_M, POSE, ratio, type ActorKind } from './kinds';

const HEIGHT_M = 1.6;

interface Info {
  kind: RideKind;
  /** Set for the ridden one. */
  look?: PlayerLook;
}

export const rideKind: ActorKind = {
  kind: 'ride',
  channels: [
    ...POSE,
    ratio('clip'),
    ratio('time'),
    metres('rolled'),
    ratio('bars'),
    ratio('turns'),
  ],
  capture(s, around, add) {
    const view = s.rides?.view();
    const at = s.current;
    if (view && at)
      add('me/ride', JSON.stringify({ kind: view.kind, look: s.look } satisfies Info), [
        at.x,
        at.y,
        at.z,
        at.yaw,
        RIDE_CLIPS.indexOf(view.clip),
        view.timeS,
        view.metres,
        view.steer,
        view.turns,
      ]);
    for (const v of s.rides?.waiting(around.x, around.z, NEAR_M / 2) ?? [])
      add(`ride${v.id}`, JSON.stringify({ kind: v.kind } satisfies Info), [
        v.x,
        s.walker!.groundAt(v.x, v.z),
        v.z,
        v.yaw,
        0,
        0,
        0,
        0,
        0,
      ]);
  },
  hideLive(s) {
    s.rides?.setShown(false);
    return () => s.rides?.setShown(true);
  },
  async createStage(s) {
    const shapes = new Map(
      await Promise.all(
        RIDE_KINDS.map(async kind => [kind, await loadRideShape(s.scene, kind)] as const),
      ),
    );
    return {
      puppet(text) {
        let info: Info;
        try {
          info = JSON.parse(text) as Info;
        } catch {
          return null;
        }
        const shape = shapes.get(info.kind);
        if (!shape) return null;
        const model = createRideModel(s.scene, info.kind, shape);
        const body = info.look ? createPlayerFigure(s.scene, 'replay-rider', HEIGHT_M) : null;
        body?.setLook({ ...DEFAULT_LOOK, ...info.look });
        body?.setVisible(true);
        return {
          apply(v, dt) {
            const feet = { x: v.x!, y: v.y!, z: v.z! };
            model.root.position.set(feet.x, feet.y, feet.z);
            model.root.rotation.y = v.yaw!;
            if (!body) return;
            model.root.scaling.setAll((body.hipM() ?? MAN_HIP_M) / MAN_HIP_M);
            model.turn(v.rolled ?? 0, v.bars ?? 0, info.kind === 'bicycle' ? (v.turns ?? 0) : 0);
            const clip = RIDE_CLIPS[Math.round(v.clip ?? 0)] ?? 'ride_wait';
            body.hold({ clip, timeS: v.time ?? 0 });
            placeBody(body.root, feet, HEIGHT_M, v.yaw!, 0, false);
            body.step({ dt, metres: 0, airborne: false }, feet.y);
          },
          dispose() {
            model.dispose();
            body?.dispose();
          },
        };
      },
      dispose() {},
    };
  },
};
