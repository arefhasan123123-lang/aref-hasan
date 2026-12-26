// Opens the Chrome or Edge that is already installed, so no browser download is needed.
import { chromium } from 'playwright';

export async function openBrowser(options = {}) {
  for (const channel of ['chrome', 'msedge', undefined]) {
    try {
      return await chromium.launch({ channel, ...options });
    } catch (error) {
      if (channel === undefined) throw error;
    }
  }
}

/** Serves the project through Vite, so pages can use the real fonts, data and modules. */
export async function serve() {
  const { createServer } = await import('vite');
  const server = await createServer({ server: { port: 5190 }, logLevel: 'error' });
  await server.listen();
  return { url: server.resolvedUrls.local[0].replace(/\/$/, ''), close: () => server.close() };
}
