// Version of the running build, put in by vite.config.ts (tools/build-label.ts).
declare const __BUILD_LABEL__: string;

export const BUILD_LABEL = typeof __BUILD_LABEL__ === 'string' ? __BUILD_LABEL__ : 'dev';
