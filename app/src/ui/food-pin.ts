// The sign of a food vending machine on the minimap and the city map.
export const FOOD_ICON = '🍔';

export function drawFoodPin(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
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
  context.fillText(FOOD_ICON, x, y + 1);
  context.textAlign = 'start';
}
