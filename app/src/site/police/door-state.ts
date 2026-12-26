// How the doors of the station move and what the lock of the player's cell shows. Pure.

/** Share of the whole swing or bolt throw per second. */
export const DOOR_PER_S = 1.2;
export const BOLT_PER_S = 4;

export interface CellDoorState {
  /** 0 shut, 1 wide open. */
  swing: number;
  /** 0 drawn back, 1 thrown. */
  bolt: number;
}

export const lockedDoor = (): CellDoorState => ({ swing: 0, bolt: 1 });

export const approach = (now: number, goal: number, by: number): number =>
  now + Math.sign(goal - now) * Math.min(Math.abs(goal - now), by);

/** The bolt is drawn before the door swings, and thrown only once it is shut. */
export function stepCellDoor(state: CellDoorState, open: boolean, dt: number): CellDoorState {
  if (open) {
    const bolt = approach(state.bolt, 0, dt * BOLT_PER_S);
    return { bolt, swing: bolt > 0 ? state.swing : approach(state.swing, 1, dt * DOOR_PER_S) };
  }
  const swing = approach(state.swing, 0, dt * DOOR_PER_S);
  return { swing, bolt: swing > 0 ? 0 : approach(state.bolt, 1, dt * BOLT_PER_S) };
}

/** Red only when the door is shut and bolted. */
export const isLocked = ({ swing, bolt }: CellDoorState): boolean => swing === 0 && bolt === 1;
