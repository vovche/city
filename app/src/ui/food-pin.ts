// The signs of the food vending machines and the garages on the minimap and the city map.
export const FOOD_ICON = '🍔';
export const GARAGE_ICON = '🔧';

export const MACHINE_RADIUS_PX = 9;
const MACHINE_MIN_ZOOM = 4;
const MAX_PIN_SPAN_M = 250;

/** At the same zoom a badge on a small map can cover several blocks. Use CSS pixels like the pins. */
export function showFoodPins(zoom: number, pxPerMeter: number): boolean {
  return zoom >= MACHINE_MIN_ZOOM && 2 * MACHINE_RADIUS_PX <= pxPerMeter * MAX_PIN_SPAN_M;
}

export function drawFoodPin(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  icon = FOOD_ICON,
): void {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = '#fff4d6';
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = '#8a4b12';
  context.stroke();
  context.font = `${Math.round(radius * 1.3)}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#000';
  context.fillText(icon, x, y + 1);
  context.textAlign = 'start';
}
