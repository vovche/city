import { createTouchButton, paintHoldButton } from './touch-buttons';
import './touch-pedals.css';

type Pedal = 'gas' | 'brake';
type Finger = { source: HTMLButtonElement; on: Pedal };
const SLIP_PX = 15;

/** The driver can slide straight across from gas to brake. Each finger keeps
 * its original capture, so the button below the release cannot trigger Exit. */
export function createTouchPedals(pad: HTMLElement, drive: (gas: boolean, brake: boolean) => void) {
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const fingers = new Map<number, Finger>();
  const gas = createTouchButton('gas');
  const brake = createTouchButton('brake');
  pad.append(brake, gas);
  // Only portrait phones put the pad behind the car. Measure the safe area,
  // margins and button rows on layout changes, never during a drive frame.
  let reserved = 0;
  const measure = () => {
    if (controller.signal.aborted) return;
    const rect = pad.getBoundingClientRect();
    reserved =
      rect.height > 0 && innerWidth < innerHeight
        ? Math.min(0.28, (innerHeight - rect.top + 6) / innerHeight)
        : 0;
  };
  let observer: ResizeObserver | MutationObserver | undefined;
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(measure);
    observer.observe(pad);
    observer.observe(document.documentElement);
  } else {
    window.addEventListener('resize', measure, options);
    document.addEventListener('visibilitychange', measure, options);
    // The HUD class hides the pad. The flight mode and folding roof change its rows.
    if (typeof MutationObserver === 'function') {
      observer = new MutationObserver(measure);
      observer.observe(document.body, { attributeFilter: ['class'] });
      observer.observe(pad, { subtree: true, attributeFilter: ['class', 'style', 'hidden'] });
    }
  }
  let visible = false,
    accelerating = false,
    braking = false;
  let left: DOMRect, right: DOMRect;

  function apply() {
    let a = false,
      b = false;
    for (const finger of fingers.values()) {
      if (finger.on === 'gas') a = true;
      else b = true;
    }
    if (a === accelerating && b === braking) return;
    accelerating = a;
    braking = b;
    paintHoldButton(gas, a && !b);
    paintHoldButton(brake, b);
    drive(a, b);
  }

  function down(event: PointerEvent) {
    if (!visible || event.button !== 0 || fingers.has(event.pointerId)) return;
    event.preventDefault();
    // Read on contact only. The hit test on move never forces a layout.
    left = brake.getBoundingClientRect();
    right = gas.getBoundingClientRect();
    const source = event.currentTarget as HTMLButtonElement;
    fingers.set(event.pointerId, { source, on: source === gas ? 'gas' : 'brake' });
    try {
      source.setPointerCapture(event.pointerId);
    } catch {
      // The window observes releases on browsers that decline capture.
    }
    apply();
  }

  function lift(id: number) {
    const finger = fingers.get(id);
    if (!finger) return;
    fingers.delete(id);
    if (finger.source.hasPointerCapture?.(id)) finger.source.releasePointerCapture(id);
    apply();
  }

  function move({ pointerId, clientX: x, clientY: y }: PointerEvent) {
    const finger = fingers.get(pointerId);
    if (!finger) return;
    if (
      y < left.top - SLIP_PX ||
      y > left.bottom + SLIP_PX ||
      x < left.left - SLIP_PX ||
      x > right.right + SLIP_PX
    )
      return lift(pointerId);
    // Keep the previous pedal through the gap to avoid accidental toggles.
    const next = x <= left.right ? 'brake' : x >= right.left ? 'gas' : finger.on;
    if (finger.on === next) return;
    finger.on = next;
    apply();
  }

  function end() {
    for (const id of fingers.keys()) lift(id);
  }

  const release = (event: PointerEvent) => lift(event.pointerId);
  for (const button of [brake, gas]) {
    button.addEventListener('pointerdown', down, options);
    button.addEventListener('lostpointercapture', release, options);
  }
  window.addEventListener('pointermove', move, options);
  window.addEventListener('pointerup', release, options);
  window.addEventListener('pointercancel', release, options);
  return {
    inset: () => (visible ? reserved : 0),
    show(on: boolean) {
      visible = on;
      if (!on) end();
      brake.hidden = gas.hidden = !on;
      pad.classList.toggle('bell-touch-arc--driving', on);
      if (on && !observer) queueMicrotask(measure);
    },
    end,
    dispose() {
      end();
      controller.abort();
      observer?.disconnect();
      brake.remove();
      gas.remove();
    },
  };
}
