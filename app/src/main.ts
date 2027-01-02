import { createArt } from './start/art';
import { createOverlay } from './ui/overlay';
import { pageTown } from './app/town-choice';
import { LOAD_FAILED_TEXT } from './ui/load-progress';
import { isBenchmarkPage, isStartPage, parseModePath } from './app/params';
import { STATS_URL } from './stats/address';

/** Shared startup files. Map downloads begin only on the chosen city's route. */
async function loadGameModules() {
  // Queue HUD styles in cascade order, then fetch the engine without waiting for CSS.
  const styles = Promise.all([
    import('./ui/ui.css'),
    import('./ui/hud-regions.css'),
    import('./ui/hud-parts.css'),
  ]);
  const [game] = await Promise.all([import('./app/app'), styles]);
  return game;
}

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
  // Start the matching illustration while the menu and settings are still downloading.
  const art = createArt(pageTown());
  document.getElementById('scene')?.replaceWith(art);
  try {
    const { showStartScreen } = await import('./start/start-screen');
    showStartScreen(art);
    // Warm the cache behind the menu. A direct launch can retry a failed download.
    void loadGameModules().catch(() => undefined);
  } catch (error) {
    console.error('Menu download failed', error);
    art.remove();
    createOverlay().showError(LOAD_FAILED_TEXT, () => location.reload());
  }
} else {
  const canvas = document.getElementById('scene');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('canvas #scene is missing');
  // The published tile list can load while the engine arrives. An invitation checks the room
  // first and a development preview can select a different package. Retry failures in the loader.
  const earlyWorld =
    import.meta.env?.DEV || location.hash.startsWith('#play=')
      ? undefined
      : import('./app/world-source').then(module => module.resolveCitySource()).catch(() => null);
  // The illustration can render while the game modules and HUD are still in flight.
  const overlay = createOverlay(!isBenchmarkPage(location.pathname));
  const fail = (error: unknown) => {
    console.error('Game startup failed', error);
    overlay.showError(LOAD_FAILED_TEXT, () => location.reload());
  };
  try {
    const game = loadGameModules();
    // Reuse the ground loader's single in-flight request. Preview roots and invitations
    // must be resolved first; the editor reads its own mutable drive surface.
    if (earlyWorld && (location.pathname === '/drive' || location.pathname === '/fly')) {
      void Promise.all([import('./drive/drive-data'), import('./app/town')])
        .then(([{ loadDriveData }, { TOWN }]) => loadDriveData(`${TOWN.root}/drive.json`))
        .catch(() => undefined);
    }
    const { startApp } = await game;
    // Startup can still reject before the city's own error handling is installed.
    void startApp(canvas, overlay, earlyWorld).catch(fail);
  } catch (error) {
    fail(error);
  }
}

// After the page is on its way; without a server this code is not even loaded.
if (STATS_URL && !isBenchmarkPage(location.pathname)) {
  const page = isStartPage(location.pathname) ? 'start' : parseModePath(location.pathname);
  void import('./stats/browser').then(stats => stats.reportPage(page)).catch(() => undefined);
}
