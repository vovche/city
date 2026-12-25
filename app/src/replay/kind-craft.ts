// The helicopter and the trains.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { createHelicopterModel } from '../drive/helicopter-model';
import { createHelicopterRotors } from '../drive/helicopter-rotors';
import { metres, NEAR_M, POSE, ratio, type ActorKind } from './kinds';

const WRECK_PITCH_RAD = 0.22;
const WRECK_ROLL_RAD = 0.42;

export const heliKind: ActorKind = {
  kind: 'heli',
  channels: [...POSE, ratio('wrecked'), ratio('running')],
  capture(s, around, add) {
    const heli = s.helicopter;
    if (!heli) return;
    const { x, y, z, yaw } = heli.pose();
    if (!s.heliActive && Math.hypot(x - around.x, z - around.z) > NEAR_M) return;
    add(s.heliActive ? 'me/heli' : 'parked', '', [
      x,
      y,
      z,
      yaw,
      heli.wrecked ? 1 : 0,
      s.heliActive ? 1 : 0,
    ]);
  },
  hideLive(s) {
    const root = s.helicopter?.root;
    const shown = root?.isEnabled(false) ?? false;
    root?.setEnabled(false);
    return () => {
      if (shown) root?.setEnabled(true);
    };
  },
  async createStage(s) {
    return {
      puppet() {
        const model = createHelicopterModel(s.scene);
        const rotors = createHelicopterRotors(model);
        model.pad.setEnabled(false);
        model.shadeAnchor.setEnabled(false);
        return {
          apply(v, dt) {
            model.root.position.set(v.x!, v.y!, v.z!);
            model.root.rotation.y = v.yaw!;
            model.body.rotation.x = v.wrecked ? WRECK_PITCH_RAD : 0;
            model.body.rotation.z = v.wrecked ? WRECK_ROLL_RAD : 0;
            model.pilot.setEnabled(!!v.running);
            rotors.update(dt, !!v.running && !v.wrecked);
          },
          dispose: () => model.dispose(),
        };
      },
      dispose() {},
    };
  },
};

export const trainKind: ActorKind = {
  kind: 'train',
  channels: [...POSE, metres('length'), metres('width'), metres('height')],
  capture(s, around, add) {
    let index = 0;
    s.crossings?.forEachMovingTrain(({ to, length, width, height }) => {
      const key = `${index++}`;
      if (Math.hypot(to.x - around.x, to.z - around.z) > NEAR_M * 2) return;
      add(key, '', [to.x, to.y, to.z, to.yaw, length, width, height]);
    });
  },
  // The live train stands where it was when the replay began: a plain stand-in passes beside it.
  async createStage(s) {
    const material = new StandardMaterial('replay/train', s.scene);
    material.diffuseColor = new Color3(0.16, 0.36, 0.3);
    return {
      puppet() {
        const box = CreateBox('replay/train', { size: 1 }, s.scene);
        box.material = material;
        box.isPickable = false;
        return {
          apply(v) {
            const height = v.height ?? 3;
            box.scaling.set(v.width ?? 3, height, v.length ?? 20);
            box.position.set(v.x!, v.y! + height / 2, v.z!);
            box.rotation.y = v.yaw!;
          },
          dispose: () => box.dispose(),
        };
      },
      dispose: () => material.dispose(),
    };
  },
};
