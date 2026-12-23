// Diagnostics switches of the dashboard; speed and FPS stand among the everyday settings.
import { switchRow, type Row } from './dashboard/controls';
import { DIAG_LABELS, DIAG_ORDER, type DiagKey, type DiagSettings } from './diag-settings';

const EVERYDAY: ReadonlySet<DiagKey> = new Set(['fps', 'speed']);

export function createDiagRows(options: {
  get(): DiagSettings;
  set(key: DiagKey, value: boolean): void;
}): Row[] {
  return DIAG_ORDER.filter(key => !EVERYDAY.has(key)).map(key =>
    switchRow(`bell-diag-${key}`, DIAG_LABELS[key], {
      get: () => options.get()[key],
      set: value => options.set(key, value),
    }),
  );
}
