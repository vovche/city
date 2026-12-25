// Told once, the first time somebody gets into the Cybertruck: it can be driven into the river.
import { createStationToast } from '../ui/station-toast';

const SEEN_KEY = 'city.hint.cybertruck';
/** Long enough to read while already driving off, ms. */
const SHOWN_MS = 8000;
const TEXT = '🌊 Кібертрак плаває: на ньому можна їхати по воді!';

export function createCybertruckHint(): () => void {
  const toast = createStationToast('bell-cybertruck-hint');
  let seen = false;
  return () => {
    if (seen) return;
    seen = true;
    // Storage may be refused; then the hint comes once per visit.
    try {
      if (localStorage.getItem(SEEN_KEY)) return;
      localStorage.setItem(SEEN_KEY, '1');
    } catch {}
    toast.show(TEXT, SHOWN_MS);
  };
}
