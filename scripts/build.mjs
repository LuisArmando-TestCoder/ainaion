import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { lineModels } from './line-models.mjs';
import { surveyBytes } from './survey-bytes.mjs';

const survey = {
  name: 'survey',
  setup: ({ onResolve, onLoad }) => {
    onResolve({ filter: /\/survey\.bin$/ }, () => ({ path: 'survey', namespace: 'survey' }));
    onLoad({ filter: /.*/, namespace: 'survey' }, () => ({ contents: surveyBytes(), loader: 'binary' }));
  },
};

const result = await build({
  entryPoints: ['src/app/main.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: false,
  write: false,
  loader: { '.bin': 'binary' },
  plugins: [survey, lineModels],
});
const bundle = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
const shell = await readFile('src/app/index.html', 'utf8');
const look = await readFile('src/app/look.css', 'utf8');
const font = await readFile('assets/archivo/archivo-wdth.woff2', 'base64');
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', shell.replace('__LOOK__', () => look.trimEnd()).replace('__FONT__', font).replace('__BUNDLE__', () => bundle));
console.log(`dist/index.html ${(bundle.length / 1024).toFixed(1)} KiB of script`);
