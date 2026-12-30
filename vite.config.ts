import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1000 }, // three.js alone is over the default
  // Listed so that Vite prepares them before the first visit. Finding them late would reload the page under a running tool.
  optimizeDeps: { include: ['three', 'three/addons/postprocessing/Pass.js', 'three/addons/libs/lil-gui.module.min.js'] },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 120_000 }, // some draw several pictures without a graphics card, side by side with others
});
