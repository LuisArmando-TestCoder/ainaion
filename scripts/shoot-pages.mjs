import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, cross, normalize, rotateAround, scale } from '../src/engine/math/vec3.ts';

const [folder = 'dist/pages', chosen = 'garden-enters,garden-falls,garden-lands,garden,garden-behind,garden-flies,unfolded,in-hand,wood-falls,wood,wood-behind,signs,turning,words,leafed,lifted,carried,over,falling,back', width = '960', height = '540', frames = '3'] = process.argv.slice(2);
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
process.on('uncaughtException', (error) => { console.log(error.message); browser.process().kill(); process.exit(1); });
const page = await browser.newPage();
const failures = [];
page.on('console', (message) => message.text().includes('AudioContext') || failures.push(message.text()));
page.on('pageerror', (error) => failures.push(error.message));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
await mkdir(folder, { recursive: true });

const state = () => page.evaluate(() => window.ainaion.state());
const pass = (seconds) => page.evaluate((spent) => window.ainaion.advance(spent), seconds);
const press = async (key, seconds) => {
  await page.keyboard.press(key);
  await pass(seconds);
};
const expect = (isSo, what) => isSo || failures.push(what);
const help = () => page.evaluate(() => document.getElementById('book').dataset.help);
const names = new Set(chosen.split(','));
const shoot = async (name, eye, target) => {
  if (!names.has(name)) return;
  await page.evaluate((from, to) => window.ainaion.watchFrom(from, to), eye ?? null, target ?? [0, 0, 0]);
  const image = await page.evaluate(async (shot) => {
    for (let frame = 0; frame < shot.frames; frame++) await window.ainaion.capture(shot.width, shot.height);
    return window.ainaion.capture(shot.width, shot.height);
  }, { width: Number(width), height: Number(height), frames: Number(frames) });
  await writeFile(`${folder}/${name}.png`, Buffer.from(image.split(',')[1], 'base64'));
  const { stage, chapters, translated, sheet } = (await state()).book;
  console.log(name, JSON.stringify({ stage, chapters: chapters.join(''), translated, sheet }), await help());
};
const besidePage = (at, metres) => {
  const up = normalize(at);
  const aside = normalize([up[1], -up[0], 0]);
  return { feet: add(at, scale(aside, metres)), aside, up };
};
const TURNS = 8;
const pageOf = async (chapter) => (await state()).pages.lying.find((each) => each.chapter === chapter);
const lookRoundFor = async (chapter, place) => {
  const up = normalize(place);
  const ahead = normalize(cross(up, Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  for (let turn = 0; turn < TURNS; turn++) {
    await page.evaluate((spot, face) => window.ainaion.standAt(spot, face), place, rotateAround(ahead, up, (2 * Math.PI * turn) / TURNS));
    await pass(1);
    if (await pageOf(chapter)) return;
  }
};
const watchFall = async (chapter, name) => {
  const stops = [['enters', 0.6], ['falls', 1.2], ['lands', 2.2]];
  for (const [stop, seconds] of name ? stops : []) {
    await pass(seconds);
    await shoot(`${name}-${stop}`, null);
  }
  for (let spent = 0; spent < 20 && !(await pageOf(chapter))?.isStill; spent++) await pass(1);
  expect((await pageOf(chapter))?.isStill, `the page ${chapter} never came to rest`);
};
const gather = async (chapter, name) => {
  const place = (await state()).pages.waiting.find((each) => each.chapter === chapter);
  await lookRoundFor(chapter, place.at);
  expect(await pageOf(chapter), `the page ${chapter} does not come down`);
  await watchFall(chapter, name);
  const { at } = await pageOf(chapter);
  const { feet, aside } = besidePage(at, 1.7);
  await page.evaluate((spot, face) => window.ainaion.standAt(spot, face), feet, scale(aside, -1));
  await pass(2.5);
  expect((await help()) === 'gather', `no help beside the page ${chapter}`);
  if (name) {
    await shoot(name, add(at, add(scale(aside, 1.5), scale(normalize(at), 1.1))), at);
    await shoot(`${name}-behind`, null);
  }
  await press('KeyR', 0.5);
  if (name) await shoot(`${name}-flies`, null);
  await pass(1);
  expect((await state()).book.chapters.includes(chapter), `the page ${chapter} did not come`);
};

await pass(0.5);
const { lying, waiting } = (await state()).pages;
console.log('near', lying.length, 'far', waiting.length);
expect(lying.length + waiting.length === 12, `${lying.length + waiting.length} pages have a place on the first planet, not 12`);

await gather('y', 'garden');
await press('KeyR', 2.8);
await shoot('unfolded');
expect((await help()) === 'shut', 'one page alone offers leaves to turn');
await press('ArrowRight', 2);
expect((await state()).book.sheet === 0, 'one page alone could be leafed through');
await press('KeyR', 1.7);
await shoot('in-hand');
await gather('j', 'wood');

const { up, across, inward, radius, gallery, farHall } = await page.evaluate(() => window.ainaion.caves());
const inCave = ([x, y, z]) => scale(normalize(add(scale(up, radius), add(scale(across, x), scale(inward, z)))), radius + y);
await page.evaluate(({ stand, face }) => window.ainaion.perchAt(stand, face), { stand: inCave(add(gallery, [0.6, 0, farHall.to - 6 - 2.4])), face: inward });
await pass(3);
expect((await help()) === 'take', 'the book cannot be taken with pages in hand');
await press('KeyR', 2.2);
expect((await state()).book.hasBook, 'the book was not taken');
await press('KeyR', 1.5);
await shoot('signs');
await pass(2);
await shoot('turning');
await pass(3.5);
await shoot('words');
expect((await state()).book.translated === 1, 'the signs did not turn into words');
expect([...(await state()).book.chapters].sort().join('') === 'jy', 'the book holds other chapters than the gathered ones');
const { sheet } = (await state()).book;
await press('ArrowRight', 2);
expect((await state()).book.sheet === sheet + 1, 'the book could not be leafed through');
await shoot('leafed');

const TURN_SECONDS = 1.7;
const besideBook = async () => {
  const { position } = await state();
  const top = normalize(position);
  const book = add(position, add(scale(top, 1.12), scale(inward, 0.38)));
  return [0.5, -0.5].map((aside) => [add(book, add(scale(across, aside), add(scale(top, 0.2), scale(inward, -0.3)))), book]);
};
const turnedThrough = async (key, stops) => {
  await page.keyboard.press(key);
  let spent = 0;
  for (const [name, share] of stops) {
    await pass((share - spent) * TURN_SECONDS);
    spent = share;
    await shoot(name, null);
    const sides = await besideBook();
    for (const [index, [eye, target]] of sides.entries()) if (names.has(name)) {
      names.add(`${name}-${index}`);
      await shoot(`${name}-${index}`, eye, target);
    }
  }
  await pass(TURN_SECONDS);
};
await turnedThrough('ArrowRight', [['lifted', 0.34], ['carried', 0.5], ['over', 0.64], ['falling', 0.8]]);
await turnedThrough('ArrowLeft', [['back', 0.5]]);
if ((await page.evaluate(() => document.body.dataset.state)) === 'failed') failures.push(await page.evaluate(() => document.getElementById('notice').textContent));
failures.forEach((failure) => console.log(`[failed] ${failure}`));
browser.process().kill();
server.closeAllConnections();
server.close();
process.exit(failures.length ? 1 : 0);
