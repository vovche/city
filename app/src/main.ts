import { isStartPage } from './app/params';

// `/` greets the player; the mode pages load the engine and go straight to the city.
if (location.pathname === '/fly' && new URLSearchParams(location.search).has('poltava')) {
  const { survey } = await import('./poltava');
  await survey(document.querySelector('canvas')!);
} else if (isStartPage(location.pathname)) {
  document.getElementById('scene')?.remove();
  const { showStartScreen } = await import('./start/start-screen');
  showStartScreen();
} else {
  const canvas = document.getElementById('scene');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('canvas #scene is missing');
  await Promise.all([
    import('./ui/ui.css'),
    import('./ui/hud-regions.css'),
    import('./ui/hud-parts.css'),
  ]);
  const { startApp } = await import('./app/app');
  void startApp(canvas);
}
