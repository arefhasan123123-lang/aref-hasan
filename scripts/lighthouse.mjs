// Lighthouse on the production build, phone and desktop. Usage: npm run build && npm run lighthouse
// Another address can be measured too: npm run lighthouse -- https://example.com
import { launch } from 'chrome-launcher';
import lighthouse, { desktopConfig } from 'lighthouse';
import { preview } from 'vite';

const given = process.argv.find((a) => a.startsWith('http'));
const server = given ? undefined : await preview({ preview: { port: 4180, strictPort: true }, logLevel: 'error' });
const base = (given ?? server.resolvedUrls.local[0]).replace(/\/$/, '');
const paths = ['/', '/ar/', '/projects/campusworld/', '/ar/projects/mimo-ber-simulation/'];
const chrome = await launch({ chromeFlags: ['--headless=new', '--no-first-run'] });
const options = { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'] };

let lowest = 100;
for (const [device, config] of [['phone', undefined], ['desktop', desktopConfig]]) {
  for (const path of paths) {
    const { lhr } = await lighthouse(base + path, options, config);
    const scores = Object.values(lhr.categories).map((c) => `${c.title} ${Math.round(c.score * 100)}`);
    lowest = Math.min(lowest, ...Object.values(lhr.categories).filter((c) => c.score !== null).map((c) => c.score * 100));
    const value = (id) => lhr.audits[id]?.displayValue;
    console.log(`${device} ${path}\n  ${scores.join(', ')}\n  LCP ${value('largest-contentful-paint')}, TBT ${value('total-blocking-time')}, CLS ${value('cumulative-layout-shift')}`);
    const failed = process.argv.includes('--details') ? Object.values(lhr.audits).filter((a) => a.score !== null && a.score < 0.9 && ['binary', 'numeric', 'metricSavings'].includes(a.scoreDisplayMode)) : [];
    if (failed.length) console.log(`  to improve: ${failed.map((a) => a.id).join(', ')}`);
  }
}
try { await chrome.kill(); } catch { /* Windows sometimes still holds the temporary profile */ }
await server?.close();
console.log(`lowest score: ${Math.round(lowest)}`);
process.exit(0);
