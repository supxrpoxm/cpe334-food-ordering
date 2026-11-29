import { defineConfig } from 'vitest/config';
import './tests/support/env';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', 'server/tests/**'],
    environment: 'node',
    globals: false,
    fileParallelism: false,
    maxWorkers: 1,
    sequence: {
      concurrent: false,
    },
    globalSetup: ['./tests/support/global-setup.ts'],
    setupFiles: ['./tests/support/setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
