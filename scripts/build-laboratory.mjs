import { bundled } from './bundling.mjs';
import { lineModels } from './line-models.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const script = await bundled('preview/laboratory.ts', [lineModels]);
const shell = await readFile('preview/laboratory.html', 'utf8');
const look = await readFile('src/app/look.css', 'utf8');
const font = await readFile('assets/archivo/archivo-wdth.woff2', 'base64');
await mkdir('dist', { recursive: true });
await writeFile('dist/laboratory.html', shell.replace('__LOOK__', () => look.trimEnd()).replace('__FONT__', font).replace('__BUNDLE__', () => script));
console.log(`dist/laboratory.html ${(script.length / 1024).toFixed(0)} KiB of script`);
