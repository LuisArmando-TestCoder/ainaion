/** @central Takes the first lesson the way a learner does, on the real page with a real keyboard and mouse (the temple is painted plainly where there is no graphics card): he opens the classroom from the menu, measures the pull with a watch, answers wrong, answers right, and every verdict must be the one the stone earned: node scripts/verify-classroom.mjs [folder for pictures]. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { LESSON_ENDS } from '../src/app/classroom/first-lesson.ts';
import { paintTemplePlainly } from './plain-temple.mjs';
import { keepPictures } from './stills.mjs';

const [folder] = process.argv.slice(2);
const PATIENCE_MILLISECONDS = 600000;
const STEP = 1 / 30;
const SIZE = { width: 960, height: 540, deviceScaleFactor: 0.4 };
const PICTURE = { width: 640, height: 360 };
const LONGEST_WORDS = `${LESSON_ENDS} ${'word '.repeat(24)}`;
const SCREENS = [{ width: 667, height: 375 }, { width: 390, height: 844 }, { width: 1440, height: 900 }];
const UP_SPEED = 12;
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
if (folder) await mkdir(folder, { recursive: true });
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: PATIENCE_MILLISECONDS });
const page = await browser.newPage();
page.on('pageerror', (error) => console.log(`page error: ${error.message}`));
await page.evaluateOnNewDocument(keepPictures);
if (process.platform !== 'darwin') await page.evaluateOnNewDocument(paintTemplePlainly);
await page.setViewport(SIZE);
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: PATIENCE_MILLISECONDS });

const show = async () => {
  await page.evaluate((seconds) => window.ainaion.showFrame(seconds), STEP);
  const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
  if (failure) throw new Error(failure);
};
const pass = async (seconds) => {
  await page.evaluate((amount) => window.ainaion.advance(amount), seconds);
  await show();
};
const shoot = async (moment) => {
  if (!folder) return;
  const picture = await page.evaluate(({ width, height }) => window.ainaion.capture(width, height), PICTURE);
  await writeFile(`${folder}/${moment}-world.png`, Buffer.from(picture.split(',')[1], 'base64'));
  await page.evaluate(async (source) => {
    const still = Object.assign(new Image(), { id: 'still', src: source });
    still.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    await still.decode();
    document.getElementById('world').after(still);
  }, picture);
  await page.setViewport({ ...SIZE, deviceScaleFactor: 1.5 });
  await page.screenshot({ path: `${folder}/${moment}.jpg`, type: 'jpeg', quality: 90 });
  await page.setViewport(SIZE);
  await page.evaluate(() => document.getElementById('still').remove());
};
const read = (name) => page.$eval(`#lesson [data-${name}]`, (element) => element.textContent);
const press = async (name) => (await page.$(`#lesson [data-${name}]`)).click();
const answer = async (value) => {
  await page.click('#lesson input');
  await page.keyboard.type(value);
  await page.keyboard.press('Enter');
};
const check = (isRight, words) => {
  if (!isRight) throw new Error(words);
  console.log(`ok: ${words}`);
};
const tone = () => page.$eval('#lesson', ({ dataset }) => dataset.tone);

await page.evaluate(() => document.querySelector('[data-act="classroom"]').click());
await pass(1);
check(await page.$eval('#lesson', (card) => !card.hidden && card.offsetHeight > 0), 'the menu opens the lesson');
await shoot('1-the-pull');

await press('show');
await pass(1.4);
await shoot('2-stone-in-the-air');
await pass(3);
const seconds = Number.parseFloat(await read('watch'));
check(seconds > 2.5 && seconds < 3.6, `the watch stopped at ${seconds} s`);
await answer('4');
await show();
check(await tone() === 'wrong', `4 is told: ${await read('says')}`);
await answer(((2 * UP_SPEED) / seconds).toFixed(1).replace('.', ','));
await show();
check(await tone() === 'right', `${((2 * UP_SPEED) / seconds).toFixed(1)} is told: ${await read('says')}`);
await shoot('3-answered');
await press('hints');
check(await page.$eval('#lesson [data-hint]', ({ offsetHeight }) => offsetHeight > 0), 'the idea is shown when it is asked for');

await press('on');
await show();
check(await tone() === 'none', `the next question is asked: ${await read('title')}`);
await answer('45');
await pass(0.6);
await shoot('4-aiming-at-the-light');
await pass(20);
check(await tone() === 'wrong', `45 is told: ${await read('says')}`);
await press('step="3"');
await answer('61.1');
await pass(20);
await shoot('5-around-the-world');
await pass(40);
check(await tone() === 'right', `the circle is told: ${await read('says')}`);
await shoot('6-back-in-the-hand');

const fits = () => page.$eval('#lesson', (card) => card.scrollHeight - card.clientHeight <= 1 && card.getBoundingClientRect().bottom <= innerHeight);
for (const size of SCREENS) {
  await page.setViewport(size);
  for (const step of ['1', '2', '3', '4', '5']) {
    await press(`step="${step}"`);
    await page.$eval('#lesson [data-says]', (says, words) => { says.textContent = words; }, LONGEST_WORDS);
    if (folder && step === '1') await page.screenshot({ path: `${folder}/card-${size.width}.jpg`, type: 'jpeg' });
    check(await fits(), `question ${step} with a long answer fits ${size.width} by ${size.height}`);
    await press('hints');
    check(await fits(), `question ${step} with its idea fits ${size.width} by ${size.height}`);
  }
}
await browser.close();
server.closeAllConnections();
server.close();
