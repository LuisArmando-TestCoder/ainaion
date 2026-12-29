/** @central Falls from the sky over Voluna in the real page and photographs it: the first seconds high up, then nearer the ground the dive, each move at its height, the last metres, the landing and the replay: node scripts/shoot-fall.mjs [folder] [hour] [page]. It stops with an error when the being does not fall, does not perform, does not land or cannot be watched again. */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { paintTemplePlainly } from './plain-temple.mjs';
import { browserArgs, browserPath } from './browser-path.mjs';

const LOADING_MILLISECONDS = 600000;
const SIZE = { width: 960, height: 540 };
const [folder = 'fall', hour = 'dusk', page = 'dist/index.html'] = process.argv.slice(2);
const SCENES = [
  { name: 'begins', holds: [], seconds: 2 },
  { name: 'spread', holds: [], seconds: 8 },
  { name: 'dive', holds: ['KeyW'], seconds: 6, sinks: 4200 },
  { name: 'arrow', holds: ['KeyC'], seconds: 5 },
  { name: 'back-flip', holds: ['KeyS'], taps: 'Space', seconds: 0.7 },
  { name: 'rests', holds: [], seconds: 3 },
  { name: 'roll', holds: ['KeyD'], taps: 'Space', seconds: 0.7 },
  { name: 'rests-again', holds: [], seconds: 3 },
  { name: 'swan', holds: ['KeyS', 'ShiftLeft'], taps: 'Space', seconds: 0.8 },
  { name: 'rests-more', holds: [], seconds: 3 },
  { name: 'pirouette', holds: ['ShiftLeft'], taps: 'Space', seconds: 1 },
];
const EXPECTED = { 'back-flip': 'back-flip', roll: 'roll-right', swan: 'swan', pirouette: 'pirouette' };

const playScene = async ({ holds, taps, seconds, size, sinks = 0 }) => {
  const { advance, state, capture, liftBy } = window.ainaion;
  if (sinks) liftBy(-sinks);
  const press = (codes, isDown) => codes.forEach((code) => window.dispatchEvent(new KeyboardEvent(isDown ? 'keydown' : 'keyup', { code })));
  press(holds, true);
  if (taps) {
    press([taps], true);
    advance(0.05);
    press([taps], false);
  }
  advance(seconds);
  const picture = await capture(size.width, size.height, 1);
  const { fall } = state();
  press(holds, false);
  return { picture, fall };
};

await mkdir(folder, { recursive: true });
const html = await readFile(page);
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS * 2 });
const failures = [];
const expect = (holds, words) => holds || failures.push(words);
try {
  const world = await browser.newPage();
  world.on('pageerror', ({ message }) => console.log(`[pageerror] ${message}`));
  world.on('console', (message) => message.type() === 'error' && console.log(`[console] ${message.text().slice(0, 600)}`));
  await world.evaluateOnNewDocument(paintTemplePlainly);
  await world.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await world.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  const keep = async (name, { picture, fall }) => {
    await writeFile(`${folder}/${name}.png`, Buffer.from(picture.split(',').pop(), 'base64'));
    console.log(name, JSON.stringify(fall));
  };
  await world.evaluate(async (hour) => {
    await window.ainaion.roots().open();
    document.querySelector(`[data-hour="${hour}"]:not([data-place])`).click();
    document.querySelector('[data-place="sky-fall"]').click();
  }, hour);
  for (const scene of SCENES) {
    const seen = await world.evaluate(playScene, { ...scene, size: SIZE });
    await keep(scene.name, seen);
    expect(seen.fall.isFalling, `${scene.name}: the being does not fall`);
    if (EXPECTED[scene.name]) expect(seen.fall.move === EXPECTED[scene.name], `${scene.name}: performs ${seen.fall.move}`);
  }
  const down = await world.evaluate(() => {
    const { advance, state } = window.ainaion;
    let waited = 0;
    while (state().fall.isFalling && state().fall.landsIn > 1 && waited < 260) {
      advance(0.1);
      waited += 0.1;
    }
    return waited;
  });
  await keep('arrives', await world.evaluate(playScene, { holds: [], seconds: 0.02, size: SIZE }));
  await keep('landed', await world.evaluate(playScene, { holds: [], seconds: 1.6, size: SIZE }));
  console.log('seconds more to the ground', down.toFixed(1));
  const { fall } = await world.evaluate(playScene, { holds: [], seconds: 3, size: SIZE });
  expect(fall.isKept, 'the fall was not kept');
  for (let view = 0; view < 8; view++) {
    const seen = await world.evaluate(playScene, { holds: view === 0 ? ['KeyY'] : [], seconds: [0.5, 6, 4, 6, 2, 2, 2, 2][view], size: SIZE });
    await keep(`replay-${view}`, seen);
    expect(seen.fall.isReplaying, `replay ${view} does not play`);
  }
  const left = await world.evaluate(playScene, { holds: ['KeyY'], seconds: 0.2, size: SIZE });
  expect(!left.fall.isReplaying, 'the replay cannot be left');
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
failures.forEach((words) => console.error(`FAILED ${words}`));
process.exitCode = failures.length > 0 ? 1 : 0;
