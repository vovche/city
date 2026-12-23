// The imported policy stays sparse. Defaults describe the generator, and moving
// a slider only writes the changed field, once at the end of the gesture.
import { PRIVATE_DEFAULTS } from './plan';
import { el, slider } from './hud-widgets';
import type { EditHudHandlers } from './hud-types';
import type { ZonePanel } from './tools/plan-types';

export function privateControls(send: EditHudHandlers['planAction']) {
  const root = el('div', 'bell-plan__homes');
  const pitch = slider(
    'Крок ділянок',
    18,
    30,
    0.5,
    plot => send({ type: 'private', patch: { plot } }),
    { commitOnChange: true, format: v => v.toLocaleString('uk-UA') + ' м' },
  );
  const gables = slider(
    'Двосхилі дахи',
    0,
    100,
    1,
    percent => send({ type: 'private', patch: { gableShare: percent / 100 } }),
    { commitOnChange: true, format: v => v.toLocaleString('uk-UA') + ' %' },
  );
  root.append(
    pitch.root,
    gables.root,
    el(
      'p',
      'bell-plan__note',
      'Садиби з’являться після запікання на вільних місцях уздовж вулиць.',
    ),
  );
  return {
    root,
    render(p: ZonePanel) {
      root.hidden = p.kind !== 'private';
      if (root.hidden) return;
      pitch.set(p.policy.plot ?? PRIVATE_DEFAULTS.plot);
      gables.set((p.policy.gableShare ?? PRIVATE_DEFAULTS.gableShare) * 100);
    },
  };
}
