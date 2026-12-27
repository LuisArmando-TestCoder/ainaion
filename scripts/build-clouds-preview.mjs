import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const { outputFiles } = await build({ entryPoints: ['preview/clouds.ts'], bundle: true, format: 'esm', target: 'es2022', write: false });
const shell = await readFile('preview/clouds.html', 'utf8');
await mkdir('dist', { recursive: true });
await writeFile('dist/clouds.html', shell.replace('__BUNDLE__', () => outputFiles[0].text.replaceAll('</script', '<\\/script')));
console.log('dist/clouds.html');
