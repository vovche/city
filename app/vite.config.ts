import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { defineConfig, normalizePath, type Connect, type Plugin } from 'vite';
import { MODE_ROUTE_PATHS } from './src/app/params';
import { bakePreviewDevPlugin } from './tools/bake-preview-plugin';
import { buildLabel } from './tools/build-label';
import { cityChunks } from './tools/city-chunks';
import { playgroundRoutes } from './tools/playground-routes';
import { modelVersions, publicHashes } from './tools/public-hashes';
import { mapPackages } from './tools/map-packages';

/** `/drive`, `/fly` and `/build` are the same page; production does the same in `deploy/`. */
function modeRoutesPlugin(): Plugin {
  const modePaths = new Set<string>(MODE_ROUTE_PATHS);
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (modePaths.has(url.pathname.replace(/\/+$/, '').toLowerCase()))
      req.url = `/index.html${url.search}`;
    next();
  };
  return {
    name: 'city-mode-routes',
    configureServer(server) {
      server.middlewares.use(rewrite);
      // Local diagnostic data is not copied into the client or the published package.
      for (const name of ['quality', 'inventory'])
        server.middlewares.use(`/__map-${name}.json`, async (_req, res) => {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          res.end(
            await readFile(new URL(`../.cache/${name}.json`, import.meta.url)).catch(() => 'null'),
          );
        });
    },
    configurePreviewServer: server => void server.middlewares.use(rewrite),
  };
}

const hashes = publicHashes();

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [modeRoutesPlugin(), playgroundRoutes(), bakePreviewDevPlugin()],
  define: {
    __BUILD_LABEL__: JSON.stringify(buildLabel()),
    __MAP_PACKAGES__: JSON.stringify(mapPackages()),
    __PUBLIC_HASHES__: JSON.stringify(hashes),
    __MODEL_VERSIONS__: JSON.stringify(modelVersions(hashes)),
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      output: {
        codeSplitting: {
          groups: [
            // The start screen uses Vite's preload helper without loading the engine.
            { name: 'preload', test: /preload-helper/, priority: 1 },
            // The car studio shares these two settings without needing the full city calendar.
            { name: 'climate', test: /[\\/]src[\\/](season|weather)[\\/]state\.ts$/, priority: 1 },
            // The mode parser and loading screen run before the first dynamic import.
            { name: 'launch', test: /[\\/]src[\\/](app[\\/]params|ui[\\/]overlay)\.ts$/ },
            {
              name: cityChunks(normalizePath(fileURLToPath(new URL('./src', import.meta.url)))),
              test: /[\\/]app[\\/]src[\\/].*\.ts$/,
              minShareCount: 2,
              includeDependenciesRecursively: false,
            },
            // Batch common engine modules. Keep shaders and less shared code lazy.
            { name: 'babylon', test: /[\\/]@babylonjs[\\/]core[\\/](?!Shaders)/, minShareCount: 5 },
          ],
        },
      },
      input: {
        city: fileURLToPath(new URL('./index.html', import.meta.url)),
        cars: fileURLToPath(new URL('./cars/index.html', import.meta.url)),
      },
    },
  },
});
