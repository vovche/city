// Anonymous statistics of the game: one small packet every five minutes of play, the rest of the
// last session at the next start. The only door of this folder.
import { createCollector, type Sample } from './collect';
import { createJourney, type FirstStep } from './journey';
import { createOutbox, type StatsStorage } from './outbox';
import { PACKET_VERSION, type About, type StatsPage } from './packet';
import { createSend, type Send } from './send';
import { createStuckWatch, type StuckSample } from './stuck';

/** Time between packets and how far it is spread, so that the players do not send together, s. */
const WINDOW_S = 300;
const SPREAD_S = 30;
const KEEP_S = 30;
const LONGEST_FRAME_S = 1;
const LONGEST_SESSION_S = 24 * 3600;
const TAB_KEY = 'bell.stats.tab';

export type StatsSample = Sample & StuckSample;

export interface Stats {
  /** Once a frame while the game is played. */
  update(dt: number, sample: StatsSample): void;
  deed(name: string): void;
  /** A kind of trouble from a short list in the code, never its text. */
  error(kind: string): void;
  stuck(x: number, z: number, reason: string): void;
  /** The player was put back on the road at (x, z). */
  rescued(x: number, z: number): void;
  /** The town can be played: sends what earlier sessions left. */
  ready(loadS: number): void;
  /** The page goes to the background, or away for good. */
  leave(closed: boolean): void;
  /** Back from the background. */
  back(): void;
  /** The option «Анонімна статистика». */
  setOn(on: boolean): void;
}

export interface StatsOptions {
  url: string;
  about: () => About;
  storage: StatsStorage | null;
  tab: string;
  on: boolean;
  send?: Send;
  now?: () => number;
  random?: () => number;
}

/** The name of this tab; it survives a reload. */
export function tabName(session: Pick<Storage, 'getItem' | 'setItem'> | null): string {
  const fresh = Math.random().toString(36).slice(2, 10);
  try {
    const known = session?.getItem(TAB_KEY);
    if (known) return known;
    session?.setItem(TAB_KEY, fresh);
  } catch {
    // Private mode: a new name every time.
  }
  return fresh;
}

/** Tests, benches and the machine of a developer are not players. */
export function countsAsPlay(place: { hostname: string; search: string }, robot: boolean): boolean {
  const local = /^(localhost|127\.|\[::1\]|192\.168\.|10\.)/.test(place.hostname);
  return !robot && !local && new URLSearchParams(place.search).get('frozen') !== '1';
}

/** Where the player came from: only the name of the site, null for a page of the game itself. */
export function cameFrom(referrer: string, own: string): string | null {
  if (!referrer) return 'direct';
  try {
    const host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, '');
    return host === own || !host ? null : host.slice(0, 60);
  } catch {
    return null;
  }
}

export interface OpenOptions extends Omit<StatsOptions, 'random'> {
  /** `document.referrer` and `location.hostname`. */
  referrer: string;
  host: string;
}

/** The page was opened: one packet, without waiting. */
export function reportOpen(page: StatsPage, options: OpenOptions): void {
  if (!options.on || !options.url) return;
  const now = options.now ?? Date.now;
  const outbox = createOutbox(options.storage, options.tab);
  const send = options.send ?? createSend(options.url, outbox, undefined, now);
  const opening = {
    page,
    ...outbox.visit(now()),
    from: cameFrom(options.referrer, options.host),
    hour: new Date(now()).getHours(),
  };
  void send({ v: PACKET_VERSION, kind: 'open', ...options.about(), ...opening });
}

export function createStats(options: StatsOptions): Stats {
  const { about, storage, tab, now = Date.now, random = Math.random } = options;
  const outbox = createOutbox(storage, tab);
  const send = options.send ?? createSend(options.url, outbox, undefined, now);
  const collector = createCollector();
  const nextWindow = (): number => WINDOW_S + (random() * 2 - 1) * SPREAD_S;
  let watch = createStuckWatch();
  let journey = createJourney();
  let on = options.on && options.url !== '';
  let seconds = 0;
  let loadS: number | null = null;
  let window = 0;
  let due = nextWindow();
  let sinceKept = 0;
  // Taken before this page writes its own window over the one it left before a reload.
  let left = on ? outbox.takeLeft(now()) : [];

  const restart = (): void => {
    collector.reset();
    window = 0;
    due = nextWindow();
  };
  const keep = (quiet: boolean, closed = false): void => {
    sinceKept = 0;
    // Another tab has sent this window while this one slept: it starts from nothing.
    if (!outbox.owned()) {
      restart();
      seconds = 0;
      journey = createJourney();
    }
    const tally = collector.tally();
    const session = { seconds: Math.round(seconds), loadS, ...journey.summary() };
    outbox.keep({ at: now(), about: about(), tally, session, quiet, closed });
  };
  /** One after another: a packet that fails must not push out the one before it. */
  const sendLeft = (): void => {
    void left.reduce((done, packet) => done.then(() => send(packet)), Promise.resolve());
    left = [];
  };
  const stuck = (x: number, z: number, reason: string | null): void => {
    if (!reason) return;
    collector.stuck(x, z, reason);
    journey.deed('stuck');
  };
  const first = (step: FirstStep | null): void => {
    if (step && outbox.first(step)) collector.first(step);
  };

  return {
    update(dt, sample) {
      if (!on) return;
      const step = Math.min(LONGEST_FRAME_S, Math.max(0, dt));
      seconds = Math.min(LONGEST_SESSION_S, seconds + step);
      window += step;
      sinceKept += step;
      collector.frame(dt, sample);
      first(journey.frame(step, sample));
      stuck(sample.x, sample.z, watch.step(step, sample));
      if (window >= due) {
        // `keep` first: it notices that the window is no longer ours.
        keep(false);
        if (collector.active()) {
          void send({ v: PACKET_VERSION, kind: 'part', ...about(), tally: collector.tally() });
        }
        restart();
        keep(false);
      } else if (sinceKept >= KEEP_S) keep(false);
    },
    deed(name) {
      if (!on) return;
      collector.deed(name);
      journey.deed(name);
    },
    error: kind => void (on && collector.error(kind)),
    stuck: (x, z, reason) => void (on && stuck(x, z, reason)),
    rescued: (x, z) => void (on && stuck(x, z, watch.rescued(x, z))),
    ready(time) {
      if (!on) return;
      loadS = Math.round(time * 10) / 10;
      first('loaded');
      keep(false);
      sendLeft();
    },
    leave(closed) {
      if (!on) return;
      sendLeft();
      keep(true, closed);
    },
    back: () => void (on && keep(false)),
    setOn(next) {
      next &&= options.url !== '';
      if (next === on) return;
      on = next;
      restart();
      watch = createStuckWatch();
      journey = createJourney();
      seconds = 0;
      left = [];
      if (!on) outbox.clear();
    },
  };
}
