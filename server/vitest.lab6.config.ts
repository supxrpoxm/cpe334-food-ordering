import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const clientReact = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: [
      { find: /^react$/, replacement: clientReact('../client/node_modules/react/index.js') },
      { find: /^react-dom\/server$/, replacement: clientReact('../client/node_modules/react-dom/server.js') },
    ],
  },
  test: {
    include: ['server/tests/lab6-regressions.test.tsx'],
    environment: 'node',
    globals: false,
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
