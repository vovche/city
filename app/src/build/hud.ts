// DOM HUD of the city builder (`/build`): the ribbon of numbers, the category bar, the status
// panel, the property panel and the minimap. The controls are built once; `render` only updates
// their values, so a drag never rebuilds the DOM. Each panel lives in its own `hud-*.ts`.
import '../ui/hud-regions.css';
import './hud-layout.css';
import './hud-status.css';
import './hud-bars.css';
import './hud-map.css';
import './hud-plan.css';
import { createNaturePanel } from './hud-nature';
import { createPlanPanel } from './hud-plan';
import { createBuildShell } from './hud-build';
import { createMinimap } from './hud-minimap';
import { createPropsPanel } from './hud-props';
import { createHudView } from './hud-view';
import { createStatusPanel } from './hud-status';
import type { EditHud, EditHudHandlers } from './hud-types';
import { el } from './hud-widgets';
import { dockHudRegion, mountHud, unmountHud } from '../ui/hud-regions';

export function createBuildHud(handlers: EditHudHandlers): EditHud {
  document.body.classList.add('bell-editor');
  const status = createStatusPanel(handlers);
  const plan = createPlanPanel(handlers);
  const nature = createNaturePanel(handlers);
  const props = createPropsPanel(handlers);
  const shell = createBuildShell(handlers);
  const view = createHudView(handlers);
  const map = createMinimap((x, z) => handlers.moveTo(x, z));
  const hint = el('div', 'bell-hint');
  hint.hidden = true;
  const label = el('div', 'bell-edit-label');
  label.hidden = true;
  status.root.append(...view.nodes);
  document.body.append(
    status.root,
    props.root,
    plan.root,
    nature.root,
    hint,
    label,
    ...shell.nodes,
  );
  // The numbers share the top row with the game's buttons; coordinates and diagnostics move into
  // the tool dock, which owns the left side here.
  mountHud(shell.ribbon, 'top-center');
  dockHudRegion('left', status.root);

  return {
    root: status.root,
    analysisHost: view.analysisHost,
    label,
    render(model) {
      document.body.classList.toggle('bell-editor--review', model.saveReview !== null);
      document.body.classList.toggle(
        'bell-editor--plan',
        !!model.plan && model.plan.tool !== 'nature',
      );
      status.render(model);
      plan.render(model);
      nature.render(model);
      props.render(model);
      view.render(model);
      shell.render(model);
      hint.textContent = model.hint ?? '';
      hint.hidden = model.hint === null;
    },
    showLabel(text, clientX, clientY) {
      label.textContent = text;
      label.style.left = `${clientX}px`;
      label.style.top = `${clientY}px`;
      label.hidden = false;
    },
    hideLabel() {
      label.hidden = true;
    },
    setAltitude: view.setAltitude,
    drawMap: map.draw,
    dispose(keepView = false) {
      if (!keepView)
        document.body.classList.remove('bell-editor', 'bell-editor--review', 'bell-editor--plan');
      dockHudRegion('left', null);
      unmountHud(shell.ribbon);
      status.root.remove();
      plan.dispose();
      nature.dispose();
      props.root.remove();
      for (const node of shell.nodes) node.remove();
      hint.remove();
      label.remove();
      view.dispose();
      map.dispose();
    },
  };
}
