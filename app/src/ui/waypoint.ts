// One city-map destination. Both maps use the same cyan diamond, even beyond the minimap rim.
export interface Waypoint {
  x: number;
  z: number;
  label: string;
}

export function minimapOffset(
  target: Waypoint,
  car: { x: number; z: number; yaw: number },
  pxPerMeter: number,
  radiusPx: number,
): { x: number; y: number } {
  const dx = (target.x - car.x) * pxPerMeter;
  const dz = (target.z - car.z) * pxPerMeter;
  const scale = radiusPx / Math.max(radiusPx, Math.hypot(dx, dz));
  const cos = Math.cos(car.yaw);
  const sin = Math.sin(car.yaw);
  return { x: (dx * cos - dz * sin) * scale, y: (dx * sin + dz * cos) * scale };
}

export function drawWaypoint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radiusPx: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radiusPx, radiusPx);
  ctx.rotate(Math.PI / 4);
  ctx.lineWidth = 0.2;
  ctx.fillStyle = '#61edff';
  ctx.strokeStyle = '#062933';
  ctx.fillRect(-0.7, -0.7, 1.4, 1.4);
  ctx.strokeRect(-0.7, -0.7, 1.4, 1.4);
  ctx.fillStyle = ctx.strokeStyle;
  ctx.fillRect(-0.25, -0.25, 0.5, 0.5);
  ctx.restore();
}
