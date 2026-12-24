import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const { outputFiles } = await build({ entryPoints: ['preview/medusa.ts'], bundle: true, format: 'esm', target: 'es2022', write: false });
const shell = await readFile('preview/medusa.html', 'utf8');
await mkdir('dist', { recursive: true });
await writeFile('dist/medusa.html', shell.replace('__BUNDLE__', () => outputFiles[0].text.replaceAll('</script', '<\\/script')));
console.log('dist/medusa.html');
