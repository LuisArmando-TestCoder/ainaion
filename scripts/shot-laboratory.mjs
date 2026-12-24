import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';

const [folder = 'dist/laboratory-shots', wide = '1280', tall = '720', wanted = 'molecule,atoms,pairs,shelf,method'] = process.argv.slice(2);
const html = await readFile('dist/laboratory.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 120000 });
const page = await browser.newPage();
page.on('console', (message) => console.log(`[console] ${message.text()}`));
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.evaluateOnNewDocument(() => {
  GPUCanvasContext.prototype.configure = function ({ device, format }) {
    Object.assign(this.canvas, { device, format });
  };
  GPUCanvasContext.prototype.getCurrentTexture = function () {
    const { canvas } = this;
    canvas.drawn?.destroy();
    canvas.drawn = canvas.device.createTexture({ size: [canvas.width, canvas.height], format: canvas.format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
    return canvas.drawn;
  };
});
await page.setViewport({ width: Number(wide), height: Number(tall) });
await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await mkdir(folder, { recursive: true });
const settle = () => page.waitForFunction(() => window.laboratory.bench.picture().reading?.isComplete, { timeout: 60000, polling: 60 });
await page.waitForFunction(() => window.laboratory, { timeout: 20000 });
await settle();
for (const name of wanted.split(',')) {
  if (name === 'shelf') {
    for (const recipe of [{ H: 2, O: 1 }, { C: 2, H: 6, O: 1 }, { Na: 1, Cl: 1 }, { C: 6, H: 6 }, { S: 1, F: 6 }, { C: 1, H: 4 }]) {
      await page.evaluate((next) => window.laboratory.bench.fill(next), recipe);
      await settle();
      await page.evaluate(() => window.laboratory.bench.make());
    }
  }
  await page.evaluate((next) => window.laboratory.goTo(next), name);
  await page.evaluate(async () => {
    for (let frame = 0; frame < 8; frame++) await new Promise(requestAnimationFrame);
  });
  if (name === 'shelf') await page.waitForFunction(() => [...document.querySelectorAll('.picture')].every((each) => each.firstElementChild), { timeout: 30000 });
  if (name === 'molecule') {
    await page.evaluate(async () => {
      const canvas = document.querySelector('#molecule-view');
      window.laboratory.draw();
      const { drawn, device } = canvas;
      const { width, height } = drawn;
      const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
      const buffer = device.createBuffer({ size: bytesPerRow * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
      const encoder = device.createCommandEncoder();
      encoder.copyTextureToBuffer({ texture: drawn }, { buffer, bytesPerRow }, [width, height]);
      device.queue.submit([encoder.finish()]);
      await buffer.mapAsync(GPUMapMode.READ);
      const raw = new Uint8Array(buffer.getMappedRange());
      const still = Object.assign(document.createElement('canvas'), { width, height, id: 'still' });
      still.style.cssText = `position:absolute;left:${canvas.offsetLeft}px;top:${canvas.offsetTop}px;width:${canvas.clientWidth}px;height:${canvas.clientHeight}px`;
      const pen = still.getContext('2d');
      const image = pen.createImageData(width, height);
      const isSwapped = drawn.format.startsWith('bgra');
      for (let at = 0; at < width * height; at++) {
        const from = Math.floor(at / width) * bytesPerRow + (at % width) * 4;
        image.data.set([raw[from + (isSwapped ? 2 : 0)], raw[from + 1], raw[from + (isSwapped ? 0 : 2)], raw[from + 3]], at * 4);
      }
      pen.putImageData(image, 0, 0);
      still.className = canvas.className;
      document.querySelector('#still')?.remove();
      canvas.after(still);
    });
  }
  await page.screenshot({ path: `${folder}/${name}-${wide}.png` });
  const overflow = await page.evaluate(() => [...document.querySelectorAll('.lab-page')].filter((each) => each.scrollWidth > each.clientWidth + 1).map((each) => each.dataset.page));
  if (overflow.length) console.log(`wider than the screen: ${overflow.join(', ')}`);
}
await browser.close();
server.close();
