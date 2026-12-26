import { build } from 'esbuild';
import { createServer } from 'node:http';
import { writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const RATE = 48000;

function wavHeader(byteCount) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + byteCount, 4);
  header.write('WAVEfmt ', 8);
  [[16, 16, 4], [20, 1, 2], [22, 2, 2], [24, RATE, 4], [28, RATE * 4, 4], [32, 4, 2], [34, 16, 2]].forEach(([at, value, size]) => header.writeUIntLE(value, at, size));
  header.write('data', 36);
  header.writeUInt32LE(byteCount, 40);
  return header;
}

export async function recordInBrowser(entryPoint, recorder, takes) {
  const bundled = await build({ entryPoints: [entryPoint], bundle: true, format: 'iife', globalName: 'recorder', loader: { '.bin': 'binary', '.mp3': 'binary' }, target: 'es2022', write: false });
  const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end('<!doctype html>'));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
  const record = async ({ output, args }) => {
    const page = await browser.newPage();
    const failed = new Promise((_, reject) => page.on('pageerror', reject));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.addScriptTag({ content: bundled.outputFiles[0].text });
    const { samples, note } = await Promise.race([failed, page.evaluate(async (name, given) => {
      const { channels, note } = await window.recorder[name](...given);
      const mixed = new Int16Array(channels[0].length * 2);
      channels.forEach((channel, side) => channel.forEach((value, index) => (mixed[index * 2 + side] = Math.round(Math.max(-1, Math.min(1, value)) * 32767))));
      const bytes = new Uint8Array(mixed.buffer);
      let text = '';
      for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode(...bytes.subarray(at, at + 32768));
      return { samples: btoa(text), note };
    }, recorder, args)]);
    const data = Buffer.from(samples, 'base64');
    await writeFile(output, Buffer.concat([wavHeader(data.length), data]));
    return note;
  };
  const notes = await Promise.all(takes.map(record));
  await browser.close();
  server.closeAllConnections();
  server.close();
  return notes;
}
