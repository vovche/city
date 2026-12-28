import { isBenchmarkPage, isStartPage, parseModePath } from './app/params';
import { STATS_URL } from './stats/address';

// An invitation asks for a nickname before loading the city.
if (location.pathname === '/drive' && location.hash.startsWith('#room='))
  history.replaceState(null, '', '/' + location.search + location.hash);

const params = new URLSearchParams(location.search);

// `/` greets the player; the mode pages load the engine and go straight to the city.
if (location.pathname === '/fly' && params.has('corridor')) {
  const { corridor } = await import('./corridor');
  await corridor(document.querySelector('canvas')!);
} else if (location.pathname === '/fly' && (params.has('poltava') || params.has('sumy'))) {
  const { survey, POLTAVA_SURVEY, SUMY_SURVEY } = await import('./poltava');
  await survey(
    document.querySelector('canvas')!,
    params.has('poltava') ? POLTAVA_SURVEY : SUMY_SURVEY,
  );
} else if (isStartPage(location.pathname)) {
  document.getElementById('scene')?.remove();
  const { showStartScreen } = await import('./start/start-screen');
  showStartScreen();
} else {
  const canvas = document.getElementById('scene');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('canvas #scene is missing');
  // The published tile list can load while the engine arrives. An invitation checks the room
  // first and a development preview can select a different package. Retry failures in the loader.
  const earlyWorld =
    import.meta.env?.DEV || location.hash.startsWith('#play=')
      ? undefined
      : import('./app/world-source').then(module => module.resolveCitySource()).catch(() => null);
  await Promise.all([
    import('./ui/ui.css'),
    import('./ui/hud-regions.css'),
    import('./ui/hud-parts.css'),
  ]);
  const { startApp } = await import('./app/app');
  void startApp(canvas, earlyWorld);
}

// After the page is on its way; without a server this code is not even loaded.
if (STATS_URL && !isBenchmarkPage(location.pathname)) {
  const page = isStartPage(location.pathname) ? 'start' : parseModePath(location.pathname);
  void import('./stats/browser').then(stats => stats.reportPage(page)).catch(() => undefined);
}
