/** @central Paints every menu picture on one sheet at one moment, so a new picture can be judged beside all the others: npm run pictures -- out.png 4 */
import { writeFile } from 'node:fs/promises';
import { openPictures } from './picture-page.mjs';

const [output = 'pictures.png', seconds = '4', side = '200'] = process.argv.slice(2);
const { page, close } = await openPictures();
await page.setViewport({ width: 1600, height: 900 });
await page.evaluate(
  (at, wide) => {
    document.body.style.cssText = 'margin:0;padding:12px;display:flex;flex-wrap:wrap;gap:10px;background:#3b4a60;color:#fff;font:13px sans-serif;text-align:center';
    for (const { name, paint } of window.pictures) {
      const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: wide });
      paint(canvas.getContext('2d'), wide, at);
      const entry = document.createElement('div');
      entry.append(canvas, document.createElement('br'), name);
      document.body.append(entry);
    }
  },
  Number(seconds),
  Number(side),
);
await writeFile(output, await page.screenshot({ fullPage: true }));
await close();
