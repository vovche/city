import { PROJECTS, matchProject, type ProjectId } from './building-projects';
import { el, button } from './hud-widgets';
import type { EditHudHandlers, EditHudModel } from './hud-types';

// Compact elevations show the relative height and entrance of each project.
function elevation(key: ProjectId): SVGSVGElement {
  const make = <K extends keyof SVGElementTagNameMap>(name: K) =>
    document.createElementNS('http://www.w3.org/2000/svg', name);
  const svg = make('svg');
  svg.setAttribute('viewBox', '0 0 40 35');
  svg.setAttribute('aria-hidden', 'true');
  const floors = PROJECTS[key].levels;
  const tall = floors > 2;
  const home = key === 'house' || key === 'duplex';
  const x = home ? 8 : 3,
    w = 40 - 2 * x,
    step = tall ? 3 : 7,
    top = 32 - step * floors;
  const box = (x: number, y: number, w: number, h: number, c: string) => {
    const r = make('rect');
    for (const [k, v] of Object.entries({ x, y, width: w, height: h, fill: c }))
      r.setAttribute(k, String(v));
    svg.append(r);
  };
  box(x, top - 1, w, 33 - top, tall ? '#b5d3cf' : '#ffe5b7');
  box(x + w - 4, top - 1, 4, 33 - top, tall ? '#72999c' : '#cfae78');
  const roof = make('path');
  roof.setAttribute(
    'd',
    home
      ? `M${x - 2} ${top - 1} L20 ${top - 9} L${42 - x} ${top - 1} Z`
      : `M1 ${top - 3} h38 v3 H1 Z`,
  );
  roof.setAttribute('fill', key === 'house' ? '#ed9374' : key === 'shop' ? '#66d3ad' : '#8daab6');
  svg.append(roof);
  for (let i = 0; i < floors; i++) {
    const n = tall ? 6 : home ? 3 : 4;
    for (let j = 0; j < n; j++) {
      const dx = (w - 3) / n;
      box(
        x + 2 + dx * j,
        top + i * step + 0.7,
        dx - 2,
        step * 0.48,
        (i + j) % 5 === 0 ? '#ebaa4a' : '#284857',
      );
    }
  }
  box(18, 27, 4, 5, '#213e46');
  box(1, 32, 38, 1, '#84b5a8');
  return svg;
}

export function projectControls(h: EditHudHandlers) {
  const root = el('div', 'bell-projects');
  const title = el('div', 'bell-projects__title');
  const angle = el('span', '');
  title.append(el('strong', '', 'Типові проєкти'), angle);
  const list = el('div', 'bell-projects__list');
  const more = button('', () => expand(more.getAttribute('aria-expanded') !== 'true'));
  more.className = 'bell-projects__more';
  const expand = (open: boolean) => {
    more.setAttribute('aria-expanded', String(open));
    root.classList.toggle('bell-projects--compact', !open);
  };
  expand(false);
  const buttons = (Object.keys(PROJECTS) as ProjectId[]).map(project => {
    const d = PROJECTS[project];
    const label = `${d.label} · ${d.length} × ${d.width} м · ${d.levels} пов.`;
    const node = button(
      '',
      () => {
        expand(false);
        h.planAction({ type: 'preset', project });
      },
      label,
    );
    node.dataset.project = project;
    node.setAttribute('aria-label', label);
    node.append(elevation(project), el('span', '', d.label), el('small', '', d.levels + ' пов.'));
    list.append(node);
    return node;
  });
  root.append(title, list, more);
  return {
    root,
    render(m: EditHudModel) {
      root.hidden = m.tool !== 'building';
      if (root.hidden) return;
      more.hidden = !!m.selection;
      const { length, width } = m.options;
      more.textContent =
        'Розмір і кольори · ' +
        length.toLocaleString('uk-UA') +
        ' × ' +
        width.toLocaleString('uk-UA') +
        ' м';
      const active = matchProject(m.options);
      const deg = Math.round((m.options.yaw * 180) / Math.PI);
      angle.textContent = 'Q / E  ·  ' + (((deg % 360) + 360) % 360) + '°';
      for (const node of buttons) {
        node.disabled = m.drafting;
        node.setAttribute('aria-pressed', String(node.dataset.project === active));
      }
    },
  };
}
