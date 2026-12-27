import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { bundled } from './bundling.mjs';

const [shell, script] = await Promise.all([readFile('preview/woodland.html', 'utf8'), bundled('preview/woodland.ts')]);
await mkdir('dist', { recursive: true });
await writeFile('dist/woodland.html', shell.replace('__BUNDLE__', () => script));
console.log('dist/woodland.html');
