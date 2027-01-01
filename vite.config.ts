import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1000 }, // three.js alone is over the default
  // All dependencies are modules already, so the browser can load them as they are. When Vite prepared them, tools that ran side by side threw
  // away each other's cache, and the page did not start.
  optimizeDeps: { noDiscovery: true },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 120_000 }, // some draw several pictures without a graphics card, side by side with others
});
