import { build } from 'esbuild';
import { dirname, resolve } from 'node:path';

const LOADERS = { '.bin': 'binary', '.mp3': 'binary', '.txt': 'text', '.webp': 'dataurl' };
const SHARED = { bundle: true, target: 'es2022', write: false, loader: LOADERS };

const threads = {
  name: 'threads',
  setup(work) {
    work.onResolve({ filter: /\?thread$/ }, ({ path, importer }) => ({ path: resolve(dirname(importer), path.replace('?thread', '')), namespace: 'thread' }));
    work.onLoad({ filter: /.*/, namespace: 'thread' }, async ({ path }) => {
      const { outputFiles } = await build({ ...SHARED, entryPoints: [path], format: 'iife', minify: true });
      return { contents: outputFiles[0].text, loader: 'text' };
    });
  },
};

export async function bundled(entryPoint, plugins = []) {
  const { outputFiles } = await build({ ...SHARED, entryPoints: [entryPoint], format: 'esm', plugins: [threads, ...plugins] });
  return outputFiles[0].text.replaceAll('</script', '<\\/script');
}
