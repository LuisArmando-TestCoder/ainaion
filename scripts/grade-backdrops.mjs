import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const BRIGHTEST = 0.17;
const SHOULDER = 0.24;
const QUALITY = 0.84;
const [from = 'dist/backdrops', to = 'assets/laboratory'] = process.argv.slice(2);

const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs });
const page = await browser.newPage();
await mkdir(to, { recursive: true });
for (const file of (await readdir(from)).filter((name) => name.endsWith('.png'))) {
  const source = `data:image/png;base64,${await readFile(`${from}/${file}`, 'base64')}`;
  const graded = await page.evaluate(async (address, brightest, shoulder, quality) => {
    const picture = Object.assign(new Image(), { src: address });
    await picture.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: picture.naturalWidth, height: picture.naturalHeight });
    const pen = canvas.getContext('2d');
    pen.drawImage(picture, 0, 0);
    const image = pen.getImageData(0, 0, canvas.width, canvas.height);
    const light = Float32Array.from({ length: 256 }, (_, value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
    const shown = (value) => 255 * (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);
    const { data } = image;
    for (let at = 0; at < data.length; at += 4) {
      const paint = [light[data[at]], light[data[at + 1]], light[data[at + 2]]];
      const seen = 0.2126 * paint[0] + 0.7152 * paint[1] + 0.0722 * paint[2];
      const dimmed = (brightest * (1 + shoulder)) / (seen + shoulder);
      for (let part = 0; part < 3; part++) data[at + part] = shown(Math.min(1, paint[part] * dimmed));
    }
    pen.putImageData(image, 0, 0);
    return canvas.toDataURL('image/webp', quality);
  }, source, BRIGHTEST, SHOULDER, QUALITY);
  const bytes = Buffer.from(graded.split(',')[1], 'base64');
  await writeFile(`${to}/${file.replace('.png', '.webp')}`, bytes);
  console.log(`${file} ${(bytes.length / 1024).toFixed(0)} KiB`);
}
await browser.close();
