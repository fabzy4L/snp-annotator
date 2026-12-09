// Live smoke test: loads the page, uploads RSID200.csv, annotates, checks rows.
// Needs playwright (global install) and network access to rest.ensembl.org.
// Usage: node scripts/smoke.mjs
import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  const root = execSync('npm root -g').toString().trim();
  ({ chromium } = require(path.join(root, 'playwright')));
}

const web = fileURLToPath(new URL('..', import.meta.url));
const csv = path.join(web, 'examples', 'RSID200.csv');
const PORT = 8137;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: web, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1000));

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

let failed = false;
try {
  await page.goto(`http://127.0.0.1:${PORT}/index.html`);
  await page.setInputFiles('#file', csv);
  const t0 = Date.now();
  await page.click('#annotate');
  await page.waitForSelector('#results tbody tr', { timeout: 900000 });
  console.log('time to first rows (s):', ((Date.now() - t0) / 1000).toFixed(1));
  console.log('at first rows:', (await page.$$('#results tbody tr')).length, 'rows, status:', await page.textContent('#status'));
  await page.waitForFunction(() => /^annotated (\d+) of \1$/.test(document.getElementById('status').textContent)
    || /^done/.test(document.getElementById('status').textContent)
    || document.getElementById('status').className === 'error', null, { timeout: 900000 });
  console.log('time to done (s):', ((Date.now() - t0) / 1000).toFixed(1));
  const rsids = await page.$$eval('#results tbody tr td[data-col=rsid]', (tds) => tds.map((t) => t.textContent));
  const status = await page.textContent('#status');
  await page.screenshot({ path: path.join(web, 'screenshot.png') });
  console.log('status:', status);
  console.log('rows:', rsids.length, 'empty rsid:', rsids.filter((x) => !x).length, 'console errors:', errors.length);
  if (rsids.length < 190 || rsids.some((x) => !x) || errors.length) failed = true;
} finally {
  await browser.close();
  server.kill();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
