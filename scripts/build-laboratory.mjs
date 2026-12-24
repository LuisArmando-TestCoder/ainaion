import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const { outputFiles } = await build({ entryPoints: ['preview/laboratory.ts'], bundle: true, format: 'esm', target: 'es2022', write: false, loader: { '.txt': 'text', '.bin': 'binary' } });
const shell = await readFile('preview/laboratory.html', 'utf8');
const font = await readFile('assets/archivo/archivo-wdth.woff2', 'base64');
const script = outputFiles[0].text.replaceAll('</script', '<\\/script');
await mkdir('dist', { recursive: true });
await writeFile('dist/laboratory.html', shell.replace('__FONT__', font).replace('__BUNDLE__', () => script));
console.log(`dist/laboratory.html ${(script.length / 1024).toFixed(0)} KiB of script`);
