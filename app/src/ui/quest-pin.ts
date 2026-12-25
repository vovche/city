// The places of the day's quest on the city map: a numbered flag with the name of the thing.
export interface QuestMapPin {
  x: number;
  z: number;
  label: string;
  done: boolean;
}

const RADIUS_PX = 11;
const EDGE_PX = 40;

export function drawQuestPins(
  ctx: CanvasRenderingContext2D,
  pins: readonly QuestMapPin[],
  toScreen: (x: number, z: number) => { sx: number; sy: number },
  width: number,
  height: number,
): void {
  ctx.save();
  ctx.textBaseline = 'middle';
  pins.forEach((pin, i) => {
    const { sx, sy } = toScreen(pin.x, pin.z);
    if (sx < -EDGE_PX || sx > width + EDGE_PX || sy < -EDGE_PX || sy > height + EDGE_PX) return;
    ctx.beginPath();
    ctx.arc(sx, sy, RADIUS_PX, 0, Math.PI * 2);
    ctx.fillStyle = pin.done ? '#5b8a68' : '#d6336c';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pin.done ? '✓' : String(i + 1), sx, sy + 0.5);
    ctx.textAlign = 'left';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#000c';
    ctx.strokeText(pin.label, sx + RADIUS_PX + 4, sy);
    ctx.fillText(pin.label, sx + RADIUS_PX + 4, sy);
  });
  ctx.restore();
}
