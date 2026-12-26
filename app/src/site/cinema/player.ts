// The official YouTube embedded player (youtube-nocookie.com) as a box of the page that is laid
// over the screen of the hall. Its controls stay as YouTube draws them, and nothing of the game is
// drawn over it. Exists only while somebody is in the hall.
import type { Point } from './projection';
import { quadMatrix } from './projection';

const WIDTH_PX = 960;
const HEIGHT_PX = 540;
const API_URL = 'https://www.youtube.com/iframe_api';
const READY_WITHIN_MS = 15_000;

interface YtPlayer {
  playVideo(): void;
  pauseVideo(): void;
  setVolume(volume: number): void;
  getPlayerState(): number;
  getIframe(): HTMLIFrameElement;
  destroy(): void;
}
interface YtApi {
  Player: new (element: HTMLElement, options: object) => YtPlayer;
}
type YtWindow = Window & { YT?: YtApi; onYouTubeIframeAPIReady?: () => void };
const PLAYING = 1;
const BUFFERING = 3;

let api: Promise<YtApi> | null = null;
function loadApi(): Promise<YtApi> {
  api ??= new Promise<YtApi>((resolve, reject) => {
    const page = window as YtWindow;
    if (page.YT?.Player) return resolve(page.YT);
    const script = document.createElement('script');
    page.onYouTubeIframeAPIReady = () => resolve(page.YT!);
    script.src = API_URL;
    script.onerror = () => {
      script.remove();
      api = null;
      reject(new Error('YouTube API blocked or offline'));
    };
    document.head.append(script);
  });
  return api;
}

export interface Player {
  /** Lays the box over the quad, or takes it out of sight and pauses with null. */
  show(quad: readonly [Point, Point, Point, Point] | null): void;
  volume(level: number): void;
  playing(): boolean;
  dispose(): void;
}

export function createPlayer(videoId: string, failed: (reason: string) => void): Player {
  const box = document.createElement('div');
  box.id = 'bell-cinema-player';
  box.style.cssText =
    `position:fixed;left:0;top:0;width:${WIDTH_PX}px;height:${HEIGHT_PX}px;transform-origin:0 0;` +
    'z-index:1;visibility:hidden;background:#000';
  const inner = document.createElement('div');
  box.append(inner);
  document.body.append(box);
  let player: YtPlayer | null = null;
  let ready = false;
  let gone = false;
  let shown = false;
  let resume = false;
  let level = -1;
  const fail = (reason: string): void => {
    if (!gone) failed(reason);
  };
  const timer = setTimeout(() => ready || fail('timeout'), READY_WITHIN_MS);
  // A click on the video must not keep the keyboard: the game gets it back at once.
  const refocus = (): void => {
    setTimeout(() => {
      const frame = document.activeElement;
      if (!(frame instanceof HTMLIFrameElement) || !box.contains(frame)) return;
      frame.blur();
      window.focus();
    }, 0);
  };
  addEventListener('blur', refocus);
  if (navigator.onLine === false) queueMicrotask(() => fail('offline'));
  else
    void loadApi()
      .then(yt => {
        if (gone) return;
        player = new yt.Player(inner, {
          host: 'https://www.youtube-nocookie.com',
          videoId,
          width: WIDTH_PX,
          height: HEIGHT_PX,
          playerVars: { autoplay: 1, playsinline: 1, rel: 0, hl: 'uk', origin: location.origin },
          events: {
            onReady() {
              const p = player;
              if (gone || !p) return;
              ready = true;
              p.getIframe().tabIndex = -1;
              if (level >= 0) p.setVolume(level);
              if (shown) p.playVideo();
              else resume = true;
            },
            onError: (event: { data: number }) => fail(`error ${event.data}`),
          },
        });
      })
      .catch(error => fail(String(error)));

  const playing = (): boolean => {
    const state = ready ? player!.getPlayerState() : -1;
    return state === PLAYING || state === BUFFERING;
  };
  return {
    playing,
    show(quad) {
      const matrix = quad && quadMatrix(WIDTH_PX, HEIGHT_PX, quad);
      if (matrix) box.style.transform = `matrix3d(${matrix.join(',')})`;
      if (!!matrix === shown) return;
      shown = !!matrix;
      box.style.visibility = shown ? 'visible' : 'hidden';
      if (!ready) return;
      if (!shown) {
        // Out of sight it does not play on.
        resume = playing();
        player!.pauseVideo();
      } else if (resume) player!.playVideo();
    },
    volume(next) {
      // Only on a change of ours, so the player's own slider keeps its say.
      if (next === level) return;
      level = next;
      if (ready) player!.setVolume(next);
    },
    dispose() {
      gone = true;
      clearTimeout(timer);
      removeEventListener('blur', refocus);
      player?.destroy();
      box.remove();
    },
  };
}
