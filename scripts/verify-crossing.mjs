/** @central Walks the being into a wormhole and closely past it on both sides in the real page, and counts how much of him each picture holds. He is drawn as pure black, so his pixels can be counted; when any picture holds far less of him than the pictures before and after it, a part of him was cut or painted over. With a folder as argument the pictures are kept. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder] = process.argv.slice(2);
const LOADING_MILLISECONDS = 600000;
const PICTURE = { width: 640, height: 400 };
const STEPS_A_PICTURE = 6;
const LEAST_SHARE = 0.6;
const WALKS = [
  { name: 'past it on the right', from: 4, aside: 2.6, pictures: 45, goesThrough: false },
  { name: 'past it on the left', from: 4, aside: -2.6, pictures: 45, goesThrough: false },
  { name: 'into it', from: 3.5, aside: 0, pictures: 30, goesThrough: true },
];
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
if (folder) await mkdir(folder, { recursive: true });
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
const page = await browser.newPage();
page.on('pageerror', (error) => console.log(`page error: ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
await page.evaluate(() => {
  window.ainaion.advance(1);
  document.querySelector('[data-place="portal"]').click();
  window.ainaion.advance(16);
  window.door = window.ainaion.state().doors.near;
});

async function filmed({ name, from, aside, pictures }) {
  await page.evaluate(async (ahead, across, { width, height }) => {
    const { ainaion, door } = window;
    ainaion.standAt(door.origin.map((value, axis) => value + door.normal[axis] * ahead + door.right[axis] * across), door.normal.map((value) => -value));
    ainaion.lookTo(0, 0);
    ainaion.advance(0.5);
    for (let settling = 0; settling < 20; settling++) await ainaion.capture(width, height);
  }, from, aside, PICTURE);
  await page.keyboard.down('KeyW');
  const seen = [];
  for (let at = 0; at < pictures; at++) {
    const { image, black, walked } = await page.evaluate(async (steps, { width, height }) => {
      const { ainaion, door } = window;
      for (let step = 0; step < steps; step++) ainaion.advance(1e-6);
      const image = await ainaion.capture(width, height);
      const picture = await createImageBitmap(await (await fetch(image)).blob());
      const canvas = new OffscreenCanvas(width, height).getContext('2d');
      canvas.drawImage(picture, 0, 0);
      const middle = canvas.getImageData(Math.round(width * 0.36), Math.round(height * 0.3), Math.round(width * 0.22), Math.round(height * 0.55)).data;
      let black = 0;
      for (let pixel = 0; pixel < middle.length; pixel += 4) black += middle[pixel] + middle[pixel + 1] + middle[pixel + 2] < 9 ? 1 : 0;
      const { position } = ainaion.state();
      return { image, black, walked: Math.hypot(...position.map((value, axis) => value - door.origin[axis])) };
    }, STEPS_A_PICTURE, PICTURE);
    if (folder) await writeFile(`${folder}/${name.replaceAll(' ', '-')}-${String(at).padStart(3, '0')}.png`, Buffer.from(image.split(',')[1], 'base64'));
    seen.push({ black, metres: walked });
  }
  await page.keyboard.up('KeyW');
  return seen;
}

const failures = [];
for (const walk of WALKS) {
  const seen = await filmed(walk);
  const usual = seen.map(({ black }) => black).sort((one, other) => one - other)[Math.floor(seen.length / 2)];
  const least = seen.reduce((worst, each) => (each.black < worst.black ? each : worst));
  const wentThrough = seen.at(-1).metres > 100;
  const isWhole = usual > 200 && least.black >= usual * LEAST_SHARE;
  const line = `walking ${walk.name}: ${usual} pixels of him in the usual picture, ${least.black} in the poorest, ${least.metres.toFixed(1)} m from the ball`;
  console.log(`${isWhole && wentThrough === walk.goesThrough ? 'ok  ' : 'FAIL'} ${line}`);
  if (process.env.COUNTS) console.log(seen.map(({ black }) => black).join(' '));
  if (!isWhole) failures.push(line);
  if (wentThrough !== walk.goesThrough) failures.push(`${walk.name}: he ${wentThrough ? 'went' : 'did not go'} through`);
}
await browser.close();
server.closeAllConnections();
server.close();
if (failures.length > 0) process.exitCode = 1;
