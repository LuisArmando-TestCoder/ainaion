import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const result = await build({
  entryPoints: ['src/app/main.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: false,
  write: false,
  loader: { '.bin': 'binary' },
});
const bundle = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
const shell = await readFile('src/app/index.html', 'utf8');
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', shell.replace('__BUNDLE__', () => bundle));
console.log(`dist/index.html ${(bundle.length / 1024).toFixed(1)} KiB of script`);
