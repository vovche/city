// When a wall or a tall vehicle shortens the boom, aiming farther forward
// pushes the back of the car below the screen. Find a higher, steeper view
// that still contains both ends of the car and leaves the pedals usable.
const SIDE_SHARE = 0.857;
const TOP_MARGIN = 0.121;
const PORTRAIT_TOP_MARGIN = 0.259;
const BOTTOM_MARGIN = 0.018;
const MIN_AIM_M = 0.06;
const NORMAL_BOTTOM = 0.11;
const STEPS = 8;

export function clearView(
  back: number,
  up: number,
  ahead: number,
  aimY: number,
  halfLength: number,
  width: number,
  roof: number,
  fov: number,
  aspect: number,
  inset: number,
) {
  const half = Math.tan(fov * 0.5);
  const side = half * aspect * SIDE_SHARE;
  const bottom = half * (1 - 2 * (Math.max(inset, NORMAL_BOTTOM) + BOTTOM_MARGIN));
  const top = half * (1 - 2 * (inset > 0 ? PORTRAIT_TOP_MARGIN : TOP_MARGIN));
  const behind = back - halfLength;
  const front = back + halfLength;
  const desired = back + ahead;
  const rear = (eye: number) => eye - (behind < 0 ? roof : 0);
  // Limit how far the camera looks ahead. Once behind the lens, the rear
  // roof edge replaces the wheels as the bottom-most point of the body.
  const sight = (eye: number) => {
    const height = rear(eye);
    const denominator = height - bottom * behind;
    if (denominator <= 0) return desired;
    return Math.max(
      MIN_AIM_M,
      Math.min(desired, ((eye - aimY) * (behind + height * bottom)) / denominator),
    );
  };
  function fits(eye: number) {
    const drop = eye - aimY;
    const run = sight(eye);
    const depth = eye - roof;
    // In the camera's side view the two screen borders are rays. Cross
    // and dot products test their slopes without changing the lens.
    if (rear(eye) * run - behind * drop > bottom * (behind * run + rear(eye) * drop) + 1e-6)
      return false;
    if (front * drop - depth * run > top * (front * run + depth * drop)) return false;
    const nearest = behind * run + depth * drop;
    return nearest * side >= 0.5 * width * Math.hypot(run, drop);
  }
  if (!fits(up)) {
    // This work only runs with the boom obstructed. Close in to a few cm
    // even on long buses, with a fixed maximum cost and no scene queries.
    let low = up,
      high = roof + Math.max((halfLength + 0.25) / Math.min(bottom, top), width / side, up);
    for (let i = 0; i < STEPS; i++) {
      const mid = (low + high) * 0.5;
      if (fits(mid)) high = mid;
      else low = mid;
    }
    up = high;
  }
  return { up, ahead: sight(up) - back };
}
