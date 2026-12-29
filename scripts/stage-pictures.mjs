/** @central Pictures of one of the small stages in preview/, taken in software. A stage puts an object with `shoot(view, width, height)` on the window under its own name. */
import puppeteer from 'puppeteer-core';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { browserArgs, browserPath } from './browser-path.mjs';
import { bundled } from './bundling.mjs';

export async function shootStage({ page: file, name: stage }, views) {
  const [folder, chosen = Object.keys(views).join(), width = '960', height = '540'] = process.argv.slice(2);
  const script = await bundled(`preview/${file}.ts`);
  const html = (await readFile(`preview/${file}.html`, 'utf8')).replace('__BUNDLE__', () => script);
  const server = createServer((_, response) => response.end(html));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 300000 });
  try {
    const page = await browser.newPage();
    page.on('console', (message) => {
      console.log(message.text().slice(0, 900));
      if (/Invalid|error/i.test(message.text())) process.exitCode = 1;
    });
    page.on('pageerror', ({ message }) => console.log(`FAIL: ${message}`));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 240000 });
    if (await page.evaluate(() => document.body.dataset.state) === 'failed') throw new Error(`the stage ${file} did not open`);
    await mkdir(folder, { recursive: true });
    for (const name of chosen.split(',')) {
      const { picture, drawn } = await page.evaluate((on, ...asked) => window[on].shoot(...asked), stage, views[name], Number(width), Number(height));
      await writeFile(`${folder}/${name}.png`, Buffer.from(picture.split(',')[1], 'base64'));
      console.log(name, `${drawn} triangles`, `${process.uptime().toFixed(0)} s`);
    }
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
}
