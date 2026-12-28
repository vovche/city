// Use the same Chrome and ANGLE backend for city benchmarks, route runs and screenshots.
export const CHROME_PATH =
  process.env.BELL_CHROME_PATH ??
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome');

/** Asking for desktop GL on macOS can silently select SwiftShader. */
export function headlessGraphics(gpu: boolean, platform = process.platform): string[] {
  if (!gpu) return ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  return ['--enable-gpu', platform === 'darwin' ? '--use-angle=metal' : '--use-angle=gl'];
}
