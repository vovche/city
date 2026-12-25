import { fileURLToPath } from 'node:url';
import { defineConfig, type Connect, type Plugin } from 'vite';
import { MODE_ROUTE_PATHS } from './src/app/params';
import { bakePreviewDevPlugin } from './tools/bake-preview-plugin';
import { buildLabel } from './tools/build-label';
import { publicHashes } from './tools/public-hashes';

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
    configureServer: server => void server.middlewares.use(rewrite),
    configurePreviewServer: server => void server.middlewares.use(rewrite),
  };
}

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [modeRoutesPlugin(), bakePreviewDevPlugin()],
  define: {
    __BUILD_LABEL__: JSON.stringify(buildLabel()),
    __PUBLIC_HASHES__: JSON.stringify(publicHashes()),
  },
  build: { target: 'es2022', sourcemap: true },
});
