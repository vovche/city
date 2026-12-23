// A 60 s sparkline of the frame time. Pure Canvas 2D, no dependencies.

export const CHART_SAMPLES = 30; // one sample every 2 s = 60 s on the shared time axis

export interface ChartPoint {
  frameMs: number | null;
}

interface SeriesSpec {
  id: keyof ChartPoint;
  label: string;
  color: string;
  floorMax: number;
  unit: string;
  digits: number;
}

const SERIES: readonly SeriesSpec[] = [
  {
    id: 'frameMs',
    label: 'Кадри',
    color: '#8ee6ff',
    floorMax: 33.4,
    unit: ' мс',
    digits: 1,
  },
];

const PAD_X = 2;
const PAD_BOTTOM = 3;

function formatValue(value: number | null, spec: SeriesSpec): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(spec.digits)}${spec.unit}`;
}

export class DiagChart {
  private readonly values: Record<keyof ChartPoint, (number | null)[]> = {
    frameMs: new Array(CHART_SAMPLES).fill(null),
  };

  constructor(private readonly canvas: HTMLCanvasElement) {}

  push(point: ChartPoint): void {
    for (const spec of SERIES) {
      const list = this.values[spec.id];
      list.shift();
      const value = point[spec.id];
      list.push(value !== null && Number.isFinite(value) ? value : null);
    }
    this.draw();
  }

  clear(): void {
    for (const spec of SERIES) this.values[spec.id].fill(null);
    this.draw();
  }

  draw(): void {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    const cssWidth = Math.max(120, this.canvas.clientWidth || 232);
    const cssHeight = Math.max(33, this.canvas.clientHeight || 33);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(cssWidth * dpr);
    const height = Math.round(cssHeight * dpr);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);
    const rowHeight = cssHeight / SERIES.length;
    SERIES.forEach((spec, row) => {
      const list = this.values[spec.id];
      const top = row * rowHeight;
      let maxValue = 0;
      for (const value of list) if (value !== null && value > maxValue) maxValue = value;
      const scaleMax = Math.max(spec.floorMax, maxValue * 1.15);
      ctx.font = '600 9px system-ui, sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillStyle = spec.color;
      ctx.textAlign = 'left';
      ctx.fillText(spec.label, PAD_X, top + 1);
      let last: number | null = null;
      for (let i = list.length - 1; i >= 0; i--) {
        const candidate = list[i];
        if (candidate !== null && candidate !== undefined) {
          last = candidate;
          break;
        }
      }
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e8f0ea';
      ctx.fillText(formatValue(last, spec), cssWidth - PAD_X, top + 1);

      const plotTop = top + 12;
      const plotBottom = top + rowHeight - PAD_BOTTOM;
      const plotHeight = Math.max(6, plotBottom - plotTop);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD_X, plotBottom + 0.5);
      ctx.lineTo(cssWidth - PAD_X, plotBottom + 0.5);
      ctx.stroke();

      ctx.strokeStyle = spec.color;
      ctx.lineWidth = 1.4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      let open = false;
      const stepX = (cssWidth - PAD_X * 2) / (CHART_SAMPLES - 1);
      for (let i = 0; i < list.length; i++) {
        const value = list[i];
        if (value === null || value === undefined) {
          open = false;
          continue;
        }
        const x = PAD_X + i * stepX;
        const ratio = Math.max(0, Math.min(1, value / scaleMax));
        const y = plotBottom - ratio * plotHeight;
        if (!open) {
          ctx.moveTo(x, y);
          open = true;
        } else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });
  }
}
