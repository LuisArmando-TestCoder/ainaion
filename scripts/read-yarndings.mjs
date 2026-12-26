/** @central Reads the signs the caves use out of the font Yarndings 20 and writes them, stitch by stitch, into yarndings.ts. The font is drawn at 24 pixels an em, where one stitch is exactly one pixel. */
import { readFile, writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserPath } from './browser-path.mjs';

const SIGNS = [..."abcdefghijklmnopqrstuvwxyz.,!?:;-'"];
const SOURCE = 'assets/yarndings/yarndings20.ttf';
const TARGET = 'src/engine/world/script/yarndings.ts';

const font = (await readFile(SOURCE)).toString('base64');
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
const knitted = await page.evaluate(async (data, signs) => {
  const face = new FontFace('Yarndings', `url(data:font/ttf;base64,${data})`);
  document.fonts.add(await face.load());
  const [em, stitches] = [24, 20];
  return signs.map((sign) => {
    const pen = new OffscreenCanvas(em, em).getContext('2d');
    pen.font = `${em}px Yarndings`;
    pen.fillText(sign, -1, stitches);
    const shades = Array.from({ length: em * em }, (_, at) => pen.getImageData(at % em, Math.floor(at / em), 1, 1).data[3]);
    if (shades.some((shade) => shade !== 0 && shade !== 255)) throw new Error(`"${sign}" does not lie on the grid of stitches`);
    if (shades.some((shade, at) => shade && (at % em >= stitches || at >= em * stitches))) throw new Error(`"${sign}" is larger than ${stitches} stitches`);
    const across = 1 + Math.max(...shades.map((shade, at) => (shade ? at % em : 0)));
    const rows = Array.from({ length: stitches }, (_, row) => shades.slice(row * em, row * em + stitches).map((shade) => (shade ? 1 : 0)).join(''));
    return { sign, across, rows: rows.map((row) => Number.parseInt(row, 2).toString(16).padStart(5, '0')).join(' ') };
  });
}, font, SIGNS);
browser.process().kill();

const header = '/** @central The signs of the font Yarndings 20, by the Soft Type Project Authors under the SIL Open Font License (assets/yarndings/OFL.txt). Written by scripts/read-yarndings.mjs, not by hand. A sign is twenty rows of twenty stitches from the top, each row a hexadecimal number whose highest bit is the leftmost stitch. */';
const lines = knitted.map(({ sign, across, rows }) => `  ${JSON.stringify(sign)}: { across: ${across}, rows: '${rows}' },`);
await writeFile(TARGET, `${header}\nexport interface KnittedSign {\n  readonly across: number;\n  readonly rows: string;\n}\n\nexport const YARNDINGS: Readonly<Record<string, KnittedSign>> = {\n${lines.join('\n')}\n};\n`);
console.log(`${knitted.length} signs written to ${TARGET}`);
process.exit(0);
