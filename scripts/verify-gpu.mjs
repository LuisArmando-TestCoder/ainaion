import puppeteer from 'puppeteer-core';
import { build } from 'esbuild';
import { createServer } from 'node:http';

const TOLERANCE = 1e-3;
const SEEDS = [7, 1, 2024];

const bundle = await build({ entryPoints: ['verify/height-agreement.ts'], bundle: true, format: 'esm', write: false });
const page = `<!doctype html><script type="module">${bundle.outputFiles[0].text}</script>`;
const server = createServer((_, response) => response.end(page));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--ignore-gpu-blocklist'],
});
const tab = await browser.newPage();
await tab.goto(`http://127.0.0.1:${server.address().port}/`);
await tab.waitForFunction(() => typeof window.measureAgreement === 'function');
let failed = false;
for (const seed of SEEDS) {
  const report = await tab.evaluate((s) => window.measureAgreement(s), seed);
  const ok = report.maxError <= TOLERANCE;
  failed ||= !ok;
  console.log(`${ok ? 'ok' : 'FAIL'} seed ${seed}: ${report.samples} points, max |gpu - cpu| = ${report.maxError.toExponential(2)} m`);
}
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
