// Live checks against the hosted Sepolia deployment (network required). Kept apart from
// vitest.config.ts so `bun run test` stays offline. Run with `bun run test:live`.
import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@kamui/sdk': fileURLToPath(new URL('./vendor/kamui-sdk/src/index.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['live/**/*.live.test.ts'],
    globalSetup: ['live/global-setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    retry: 0,
    // One file at a time: gentle on the services and on rate limits.
    fileParallelism: false,
  },
});
