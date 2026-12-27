import { defineConfig, devices } from '@playwright/test';
import { site } from './src/data.ts';

// Tests run against the production build: `npm run build` first, then `npm test`.
// With ONLINE=1 in the environment they run against the published site.
// Chrome and Edge use the installed browsers. WebKit needs `npx playwright install webkit` once.
const online = Boolean(process.env.ONLINE);
const address = online ? site.url : `http://localhost:4321${new URL(site.url).pathname}`;

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: 6,
  reporter: [['list']],
  timeout: 60_000,
  use: { baseURL: address, trace: 'off' },
  webServer: online ? undefined : { command: 'node node_modules/vite/bin/vite.js preview --port 4321 --strictPort', url: address, reuseExistingServer: true },
  projects: [
    { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'edge', use: { ...devices['Desktop Edge'], channel: 'msedge' }, testIgnore: /motion|physics/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: /motion|physics/ },
  ],
});
