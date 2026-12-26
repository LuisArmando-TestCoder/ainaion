/** @central Fails when the most crowded moment of the world tears the sound. It renders verify/crowded-mix.ts and measures the single final stereo mix, which must stay below full scale and must not change a quiet moment much; then it plays the same crowd live and counts the audio nodes that are still alive, which must stay few and must not grow. How much of the audio thread it takes is printed but not judged, because that depends on the machine. */
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { setTimeout as pause } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { recordInBrowser } from './record.mjs';

const RENDERS_SECONDS = 8;
const LISTENS = [6, 8, 8];
const FULL_SCALE = 0.98;
const QUIET_PEAK = { least: 0.03, most: 0.2 };
const MOST_NODES = 1500;
const MOST_GROWTH = 1.4;
const LOAD_SAMPLES = 5;
const failures = [];

const crowds = ['crowd', 'quiet'];
const rendered = await recordInBrowser('verify/crowded-mix.ts', 'renderCrowd', crowds.map((crowd) => ({ output: join(tmpdir(), `mix-${crowd}.wav`), args: [crowd, RENDERS_SECONDS] })));
const [loud, quiet] = rendered.map((peaks) => Math.max(...peaks));
console.log(`peaks: ${loud.toFixed(2)} in the crowd, ${quiet.toFixed(2)} in a quiet moment`);
if (loud > FULL_SCALE) failures.push(`the crowd reaches ${loud.toFixed(2)} of full scale`);
if (quiet < QUIET_PEAK.least || quiet > QUIET_PEAK.most) failures.push(`a quiet moment reaches ${quiet.toFixed(2)}`);

const bundled = await build({ entryPoints: ['verify/crowded-mix.ts'], bundle: true, format: 'iife', globalName: 'mix', loader: { '.bin': 'binary', '.mp3': 'binary' }, target: 'es2022', write: false });
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end('<!doctype html>'));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: [...browserArgs, '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
page.on('pageerror', ({ message }) => failures.push(`page error: ${message}`));
const inspector = await page.createCDPSession();
const alive = new Set();
let contextId;
inspector.on('WebAudio.contextCreated', ({ context }) => { if (context.contextType === 'realtime') contextId = context.contextId; });
inspector.on('WebAudio.audioNodeCreated', ({ node }) => alive.add(node.nodeId));
inspector.on('WebAudio.audioNodeWillBeDestroyed', ({ nodeId }) => alive.delete(nodeId));
await inspector.send('WebAudio.enable');
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.addScriptTag({ content: bundled.outputFiles[0].text });
await page.evaluate(() => window.mix.playCrowd('crowd'));
const counts = [];
for (const seconds of LISTENS) {
  const loads = [];
  for (let second = 0; second < seconds; second++) {
    await pause(1000);
    loads.push((await inspector.send('WebAudio.getRealtimeData', { contextId })).realtimeData.renderCapacity);
  }
  await inspector.send('HeapProfiler.collectGarbage');
  counts.push(alive.size);
  const recent = loads.slice(-LOAD_SAMPLES);
  console.log(`after ${seconds} s more: ${alive.size} nodes alive, ${Math.round((100 * recent.reduce((sum, load) => sum + load, 0)) / recent.length)} % of the audio thread on this machine`);
}
if (Math.max(...counts) > MOST_NODES) failures.push(`${Math.max(...counts)} audio nodes are alive`);
if (counts.at(-1) > MOST_GROWTH * counts[0]) failures.push(`the audio nodes keep growing: ${counts.join(', ')}`);
await browser.close();
server.closeAllConnections();
server.close();
failures.forEach((failure) => console.log(`FAIL ${failure}`));
if (!failures.length) console.log('ok the most crowded moment stays whole');
process.exitCode = failures.length ? 1 : 0;
