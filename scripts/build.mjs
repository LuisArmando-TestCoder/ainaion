import { bundled } from './bundling.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const bundle = await bundled('src/app/main.ts');
const shell = await readFile('src/app/index.html', 'utf8');
const look = await readFile('src/app/look.css', 'utf8');
const font = await readFile('assets/archivo/archivo-wdth.woff2', 'base64');
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', shell.replace('__LOOK__', () => look.trimEnd()).replace('__FONT__', font).replace('__BUNDLE__', () => bundle));
console.log(`dist/index.html ${(bundle.length / 1024).toFixed(1)} KiB of script`);
