/** @central Holds this version of the first planet against an earlier one, so a change to the engine can prove that it left the planet alone: `npm run verify:same -- <commit>`. It compares the ground, its cover, how the being walks, runs, jumps, slides and rests, and every shader, letter by letter without its spacing. Shaders that read differently are named; `--gpu` then also bakes the heights and the cover of the whole planet on the graphics card with both versions and compares every number. */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const SEEDS = [7, 2024];
const [against = 'HEAD', ...options] = process.argv.slice(2);
const isOnCard = options.includes('--gpu');
const here = resolve('.');
const scratch = mkdtempSync(join(tmpdir(), 'ainaion-same-'));
const before = join(scratch, 'before');

const readFrom = (root) => ({
  name: 'read-from',
  setup: ({ onResolve }) => {
    onResolve({ filter: /^\.\.\/src\// }, ({ path, importer }) => (importer.startsWith(join(here, 'verify')) ? { path: join(root, path.slice(3)) } : undefined));
    onResolve({ filter: /^shaders-of-version$/ }, () => ({ path: join(root, 'verify/shader-sources.ts') }));
  },
});

async function printsOf(root, name) {
  const contents = "export { groundPrint, movementPrint } from './verify/planet-prints.ts'; export { SHADERS } from 'shaders-of-version';";
  const { outputFiles } = await build({ stdin: { contents, resolveDir: here }, bundle: true, format: 'esm', platform: 'node', write: false, plugins: [readFrom(root)], loader: { '.bin': 'binary' } });
  const file = join(scratch, `${name}.mjs`);
  await writeFile(file, outputFiles[0].text);
  return import(pathToFileURL(file).href);
}

const unspaced = (text) => text.replace(/\s+/g, ' ').trim();

function told(isSame, what) {
  if (!isSame) process.exitCode = 1;
  console.log(`${isSame ? 'ok  ' : 'FAIL'} ${what}`);
}

const firstDifference = (one, other) => one.findIndex((value, index) => JSON.stringify(value) !== JSON.stringify(other[index]));

async function comparedOnCard(older, newer) {
  const [{ default: puppeteer }, { browserArgs, browserPath }] = await Promise.all([import('puppeteer-core'), import('./browser-path.mjs')]);
  const { outputFiles } = await build({ entryPoints: ['verify/bakes-compared.ts'], bundle: true, format: 'esm', write: false });
  const server = createServer((_, response) => response.end(`<!doctype html><script type="module">${outputFiles[0].text}</script>`));
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
  try {
    const tab = await browser.newPage();
    await tab.goto(`http://127.0.0.1:${server.address().port}/`);
    await tab.waitForFunction(() => typeof window.compareBakes === 'function');
    const pick = (shaders) => ({ heights: shaders['height bake'], surface: shaders['surface bake'] });
    for (const { bake, numbers, different } of await tab.evaluate((a, b) => window.compareBakes(a, b), pick(older), pick(newer))) told(different === 0 && numbers > 0, `the ${bake} baked on the card: ${different} of ${numbers} numbers differ`);
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
}

try {
  execFileSync('git', ['worktree', 'add', '--detach', before, against], { stdio: 'ignore' });
  if (!existsSync(join(before, 'node_modules'))) symlinkSync(join(here, 'node_modules'), join(before, 'node_modules'));
  const [older, newer] = await Promise.all([printsOf(before, 'before'), printsOf(here, 'now')]);
  for (const seed of SEEDS) {
    const [ground, movement] = [firstDifference(older.groundPrint(seed), newer.groundPrint(seed)), firstDifference(older.movementPrint(seed), newer.movementPrint(seed))];
    told(ground < 0, `seed ${seed}: the ground and its cover${ground < 0 ? '' : `, first different at spot ${ground}`}`);
    told(movement < 0, `seed ${seed}: walking, running, jumping, sliding and resting${movement < 0 ? '' : `, first different in leg ${movement}`}`);
  }
  const names = [...new Set([...Object.keys(older.SHADERS), ...Object.keys(newer.SHADERS)])];
  const rewritten = names.filter((shader) => unspaced(older.SHADERS[shader] ?? '') !== unspaced(newer.SHADERS[shader] ?? ''));
  console.log(`${names.length - rewritten.length} of ${names.length} shaders read exactly as before${rewritten.length ? `; rewritten: ${rewritten.join(', ')}` : ''}`);
  if (isOnCard) await comparedOnCard(older.SHADERS, newer.SHADERS);
} finally {
  execFileSync('git', ['worktree', 'remove', '--force', before], { stdio: 'ignore' });
  rmSync(scratch, { recursive: true, force: true });
}
