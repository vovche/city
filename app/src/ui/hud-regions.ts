// The HUD layout: named screen regions that stack their elements and reflow (hud-regions.css).
// A HUD element never positions itself; it is mounted into a region, so two of them cannot cover
// each other. Only the floating thumb stick, full-screen panels and map labels live outside.

export const HUD_REGIONS = [
  'top-left',
  'top-center',
  'top-right',
  'center',
  'left',
  'right',
  'bottom',
  'bottom-right',
] as const;
export type HudRegion = (typeof HUD_REGIONS)[number];

export interface HudPlacement {
  /** Place inside the region, smaller first. */
  order?: number;
  /** Region while the on-screen touch buttons are shown; the same one when absent. */
  touch?: HudRegion;
}

interface Mounted {
  region: HudRegion;
  touch: HudRegion;
}

const mounted = new Map<HTMLElement, Mounted>();
const hosts = new Map<HudRegion, HTMLElement>();
const docks = new Map<HudRegion, HTMLElement>();
let touchLayout = false;

function createRoot(): void {
  const root = document.createElement('div');
  root.id = 'bell-hud';
  root.className = 'bell-hud';
  const top = document.createElement('div');
  top.className = 'bell-hud__top';
  const body = document.createElement('div');
  body.className = 'bell-hud__body';
  for (const region of HUD_REGIONS) {
    const host = document.createElement('div');
    host.className = `bell-hud__region bell-hud__region--${region}`;
    hosts.set(region, host);
    (region.startsWith('top') ? top : body).append(host);
  }
  root.append(top, body);
  document.body.append(root);
}

function slot(element: HTMLElement, { region, touch }: Mounted): void {
  const name = touchLayout ? touch : region;
  const host = docks.get(name) ?? hosts.get(name)!;
  if (element.parentElement !== host) host.append(element);
}

export function mountHud(
  element: HTMLElement,
  region: HudRegion,
  placement: HudPlacement = {},
): void {
  if (hosts.size === 0) createRoot();
  element.style.order = String(placement.order ?? 0);
  const entry = { region, touch: placement.touch ?? region };
  mounted.set(element, entry);
  slot(element, entry);
}

export function unmountHud(element: HTMLElement): void {
  mounted.delete(element);
  element.remove();
}

/** The touch layout frees the thumb corner. */
export function setHudTouch(on: boolean): void {
  touchLayout = on;
  for (const [element, entry] of mounted) slot(element, entry);
}

/** Sends a region's elements into a panel that owns that side (the editor's tool dock). */
export function dockHudRegion(region: HudRegion, dock: HTMLElement | null): void {
  if (dock) docks.set(region, dock);
  else docks.delete(region);
  for (const [element, entry] of mounted) slot(element, entry);
}
