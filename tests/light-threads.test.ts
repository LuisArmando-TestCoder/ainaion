/** @central Holds every thread to what it works with: a module that only stands in the same entry as something a thread needs is left out of it, so a new building or creature never makes the other threads heavier. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { build, type Plugin } from 'esbuild';

const NEEDED_BY_NO_WALL = ['world/hotel/', 'world/airship/', 'mesh/hotel/', 'mesh/airship/'];

const assetsAside: Plugin = { name: 'assets-aside', setup: (work) => work.onResolve({ filter: /\.bin$|\?thread$/ }, ({ path }) => ({ path, external: true })) };

test('the thread of the laid walls carries no hotel and no airship', async () => {
  const { metafile } = await build({ entryPoints: ['src/app/laid-walls/wall-thread.ts'], bundle: true, write: false, metafile: true, format: 'esm', loader: { '.mp3': 'empty', '.webp': 'empty' }, plugins: [assetsAside] });
  const carried = Object.values(metafile.outputs).flatMap(({ inputs }) => Object.keys(inputs));
  assert.deepEqual(carried.filter((path) => NEEDED_BY_NO_WALL.some((place) => path.includes(place))), []);
});

test('no module is worth importing only for what it does when it is read', async () => {
  const { sideEffects } = JSON.parse(await readFile('package.json', 'utf8')) as { readonly sideEffects?: boolean };
  assert.equal(sideEffects, false);
});
