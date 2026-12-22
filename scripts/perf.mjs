import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { hostFactor as measuredHostFactor } from './host-speed.mjs';

const [width = '640', height = '360', frames = '5', query = ''] = process.argv.slice(2);
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--ignore-gpu-blocklist'],
  protocolTimeout: 900000,
});
const page = await browser.newPage();
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen${query ? `&${query}` : ''}`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
const hostBefore = measuredHostFactor();
const profile = await page.evaluate(async (w, h, n) => {
  window.ainaion.advance(3);
  window.ainaion.setView(1, 0);
  const measured = await window.ainaion.profile(w, h, n);
  return { ...measured, chunksDrawn: window.ainaion.state().chunksDrawn };
}, Number(width), Number(height), Number(frames));
console.log(JSON.stringify(profile, null, 1));
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
const hostFactor = Math.max(hostBefore, measuredHostFactor());
const BUDGET = { chunksDrawn: 120, softwareGpuFrame: Math.round(850 * hostFactor), simulationStep: 5 * hostFactor };
console.log(`host speed factor ${hostFactor.toFixed(2)}, software GPU frame budget ${BUDGET.softwareGpuFrame} ms`);
const overruns = [
  profile.chunksDrawn > BUDGET.chunksDrawn && `${profile.chunksDrawn} terrain chunks drawn, budget ${BUDGET.chunksDrawn}`,
  width === '640' && profile.gpuFrame > BUDGET.softwareGpuFrame && `software GPU frame ${profile.gpuFrame} ms, budget ${BUDGET.softwareGpuFrame} ms`,
  profile.cpu['simulation step'] > BUDGET.simulationStep && `simulation step ${profile.cpu['simulation step']} ms, budget ${BUDGET.simulationStep} ms`,
  failure && `the measured frame raised an error: ${failure}`,
].filter(Boolean);
overruns.forEach((overrun) => console.log(`FAIL: ${overrun}`));
process.exitCode = overruns.length ? 1 : 0;
await browser.close();
server.close();
