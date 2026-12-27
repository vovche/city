import { boxFromPose } from '../drive/city-collision';
import { frontWheelAngle } from '../drive/hero/hero-car';
import { local, offset, VAN_LENGTH_M, VAN_WIDTH_M } from '../inspection/roadside';
import { chaseCar, updateChaser, type ChaseSpec } from '../police/chase-driver';
import type { PoliceCarPorts } from '../police/police-cars';
import { VAN_ID, type install } from './inspection-road';
import type { Session } from './session';
type Post = NonNullable<ReturnType<typeof install>>;
const VAN: ChaseSpec = {
  id: 'gazelle',
  kind: 'van',
  length: VAN_LENGTH_M,
  width: VAN_WIDTH_M,
  height: 1.95,
};

export function vanMotor(
  s: Session,
  unit: Post,
  ports: PoliceCarPorts,
  surface: NonNullable<ReturnType<PoliceCarPorts['surface']>>,
) {
  const { van } = unit.post;
  let lean = 0;
  unit.collision.removeSolid(VAN_ID);
  const motor = chaseCar(
    s.scene,
    ports,
    surface,
    unit.collision,
    { ...van, s: 0, speed: 0 },
    VAN,
    VAN_ID,
    { line: null, untilS: 0 },
  );
  unit.collision.setSolid(
    VAN_ID,
    boxFromPose(van.x, van.z, van.yaw, VAN.length / 2, VAN.width / 2),
  );

  function drive(
    dt: number,
    elapsed: number,
    goal: Parameters<typeof updateChaser>[4],
    shore: Parameters<typeof updateChaser>[5],
    limit: number,
  ) {
    const from = motor.motor.pose();
    const at = updateChaser(motor, ports, dt, elapsed, goal, goal ? (shore ?? null) : null, limit);
    const turn = frontWheelAngle(motor.motor.motion());
    const motion = local(from, at).ahead;
    const height = (side: number, ahead: number) => {
      const p = offset(at, side, ahead);
      return ports.ground.heightAt(p.x, p.z) ?? at.y;
    };
    const pitch = Math.atan((height(0, 1.5) - height(0, -1.5)) / 3);
    const roll = Math.atan((height(0.82, 0) - height(-0.82, 0)) / 1.64);
    lean +=
      (Math.max(-0.062, Math.min(0.062, turn * at.speed * at.speed * 0.003)) - lean) *
      (1 - Math.exp(-7 * dt));
    unit.view.move(at, pitch, roll, motion, turn, lean);
    const velocity = dt > 0 ? 1 / dt : 0;
    s.postArea = {
      ...at,
      length: VAN.length,
      width: VAN.width,
      vx: (at.x - from.x) * velocity,
      vz: (at.z - from.z) * velocity,
    };
    return at;
  }

  return { car: motor, drive };
}
