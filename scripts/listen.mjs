import { build } from 'esbuild';
import { createServer } from 'node:http';
import { writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

const [output = 'shore-walk.wav', secondsArg = '34'] = process.argv.slice(2);
const RATE = 48000;
const bundled = await build({ entryPoints: ['verify/shore-walk.ts'], bundle: true, format: 'iife', globalName: 'shore', target: 'es2022', write: false });
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end('<!doctype html>'));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.addScriptTag({ content: bundled.outputFiles[0].text });
const { samples, stretches } = await page.evaluate(async (seconds) => {
  const { channels, stretches } = await window.shore.recordShoreWalk(seconds);
  const mixed = new Int16Array(channels[0].length * 2);
  channels.forEach((channel, side) => channel.forEach((value, index) => (mixed[index * 2 + side] = Math.round(Math.max(-1, Math.min(1, value)) * 32767))));
  const bytes = new Uint8Array(mixed.buffer);
  let text = '';
  for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode(...bytes.subarray(at, at + 32768));
  return { samples: btoa(text), stretches };
}, Number(secondsArg));
await browser.close();
server.close();

const data = Buffer.from(samples, 'base64');
const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + data.length, 4);
header.write('WAVEfmt ', 8);
[[16, 16, 4], [20, 1, 2], [22, 2, 2], [24, RATE, 4], [28, RATE * 4, 4], [32, 4, 2], [34, 16, 2]].forEach(([at, value, size]) => header.writeUIntLE(value, at, size));
header.write('data', 36);
header.writeUInt32LE(data.length, 40);
await writeFile(output, Buffer.concat([header, data]));
const first = (found) => stretches.find(found)?.seconds.toFixed(1);
console.log(`${output}: foam edge at ${first((each) => each.waterDepth > -0.1)} s, in the water at ${first((each) => each.waterDepth > 0)} s, knee deep at ${first((each) => each.waterDepth > 0.4)} s, swimming at ${first((each) => each.swimming)} s`);
