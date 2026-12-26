// Who reads the movement keys as throttle and steering instead of a direction to walk in.

export interface Seats {
  driveActive: boolean;
  heliActive: boolean;
  walker?: { riding(): boolean } | null;
  boating?: { aboard(): boolean } | null;
}

/** A car, the helicopter, a rented vehicle or glider, a rowing boat: signed keys in any camera. */
export function steers(s: Seats): boolean {
  return (
    s.driveActive || s.heliActive || (s.walker?.riding() ?? false) || (s.boating?.aboard() ?? false)
  );
}
