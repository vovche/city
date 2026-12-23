// Shared hover highlight for the tools that light the base building under the pointer.
import type { Pt } from '../geometry';
import type { ToolHost } from './types';

export function warnReadOnly(host: ToolHost, index: number): void {
  host.setNotice(
    'Контур ' +
      host.store.idAt(index) +
      ' доступний лише для перегляду. Генератор не підтримує його редагування.',
  );
  host.refresh();
}

export function hoverBuilding(host: ToolHost, hit: Pt | null): void {
  const picked = hit ? host.selection.pick(hit) : null;
  host.setHover(picked?.kind === 'building' ? picked.index : -1);
}
