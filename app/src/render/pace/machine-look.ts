// Reads what the browser tells about the machine.
import type { MachineFacts } from './machine-tier';

export function readMachine(gl: WebGL2RenderingContext | null, touch: boolean): MachineFacts {
  let gpu = '';
  try {
    const names = gl?.getExtension('WEBGL_debug_renderer_info');
    gpu = String((names && gl?.getParameter(names.UNMASKED_RENDERER_WEBGL)) ?? '');
  } catch {
    // A browser that hides the name still plays.
  }
  const { deviceMemory, hardwareConcurrency } = navigator as Navigator & { deviceMemory?: number };
  return {
    gpu,
    touch,
    memoryGb: deviceMemory ?? null,
    threads: hardwareConcurrency || 4,
    pixelRatio: window.devicePixelRatio || 1,
  };
}
