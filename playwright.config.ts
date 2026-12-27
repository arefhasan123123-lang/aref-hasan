import { defineConfig, devices } from '@playwright/test';

// Tests run against the production build: `npm run build` first, then `npm test`.
// Chrome and Edge use the installed browsers. WebKit needs `npx playwright install webkit` once.
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: 6,
  reporter: [['list']],
  timeout: 60_000,
  use: { baseURL: 'http://localhost:4321', trace: 'off' },
  webServer: { command: 'node node_modules/vite/bin/vite.js preview --port 4321 --strictPort', url: 'http://localhost:4321', reuseExistingServer: true },
  projects: [
    { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'edge', use: { ...devices['Desktop Edge'], channel: 'msedge' }, testIgnore: /motion|physics/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: /motion|physics/ },
  ],
});
