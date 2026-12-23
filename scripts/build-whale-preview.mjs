import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const { outputFiles } = await build({ entryPoints: ['preview/whales.ts'], bundle: true, format: 'esm', target: 'es2022', write: false });
const recording = await readFile('assets/reference/humpback-glacier-bay.mp3', 'base64');
const shell = await readFile('preview/whales.html', 'utf8');
await mkdir('dist', { recursive: true });
await writeFile('dist/whale-calls.html', shell.replace('__RECORDING__', () => recording).replace('__BUNDLE__', () => outputFiles[0].text));
console.log('dist/whale-calls.html');
