import { bundled } from './bundling.mjs';
import { lineModels } from './line-models.mjs';
import { pageLook } from './page-look.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const script = await bundled('preview/laboratory.ts', [lineModels]);
const shell = await readFile('preview/laboratory.html', 'utf8');
const look = await pageLook();
await mkdir('dist', { recursive: true });
await writeFile('dist/laboratory.html', shell.replace('__LOOK__', () => look).replace('__BUNDLE__', () => script));
console.log(`dist/laboratory.html ${(script.length / 1024).toFixed(0)} KiB of script`);
