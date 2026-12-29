// Runs the page in a headless browser, so that tools draw with exactly the code the page uses.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import type * as api from '../src/app/api.ts';

declare global {
  interface Window {
    orders: typeof api;
  }
}

const root = fileURLToPath(new URL('..', import.meta.url));

/** Open the page, hand it to `use`, and clean up. Anything the page complains about is printed and fails the run. */
export async function withPage<T>(use: (page: import('playwright').Page) => Promise<T>): Promise<T> {
  const server = await createServer({ root, logLevel: 'error', clearScreen: false, server: { port: 0, hmr: false } });
  const complaints: string[] = [];
  try {
    await server.listen();
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      page.on('console', (m) => {
        const harmless = m.text().includes('GPU stall due to ReadPixels'); // the price of saving a picture
        if (!harmless && (m.type() === 'error' || m.type() === 'warning')) complaints.push(m.text());
      });
      page.on('pageerror', (e) => complaints.push(e.stack ?? e.message));
      await page.goto(`${server.resolvedUrls!.local[0]}#tools`);
      await page.waitForFunction(() => window.orders, undefined, { timeout: 20_000 });
      return await use(page);
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
    if (complaints.length) {
      console.error(`The page reported:\n${complaints.join('\n')}`);
      process.exitCode = 1;
    }
  }
}
