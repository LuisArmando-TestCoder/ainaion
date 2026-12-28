/** @central Fails when an old piece does not open, does not sound at its place in the built page, or does not give the music back. It listens to the real output in real time: the cathedral by a rising sanctuary, the flute among the rocks, Satie in the dunes, the footsteps in the snow, the long song at the dark pole, one of the two mountain pieces on the temple's stairs and O's own songs in the caves, on the prairie of Voluna and in its rift. Endaro needs the whole story of the ship before it, so only its recording is opened here; tests/old-pieces.test.ts holds its place. */
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OLD_PIECE_NAMES, OLD_PIECES } from '../src/engine/music/index.ts';
import { listenToPage } from './heard-page.mjs';
import { recordInBrowser } from './record.mjs';

const LEAST_LOUD = 0.03;
const HEARD_ABOVE = -70;
const STAYS = 5;
const MOST_STAYS = 12;
const SOUNDS_WITHIN = 8;
const VOLUNA_MILLISECONDS = 900000;
const failures = [];

const opened = await recordInBrowser('verify/opened-pieces.ts', 'unpackOldPiece', OLD_PIECE_NAMES.map((name) => ({ output: join(tmpdir(), `opened-${name}.wav`), args: [name] })));
opened.forEach(({ seconds, loudness }, index) => {
  const name = OLD_PIECE_NAMES[index];
  if (Math.abs(seconds - OLD_PIECES[name].seconds) > 0.5 || Math.min(...loudness) < LEAST_LOUD) failures.push(`${name}: ${seconds} s at ${loudness}`);
  else console.log(`ok ${name}: opens, ${seconds.toFixed(1)} s`);
});

const { page, play, pick, close, listenUntil } = await listenToPage(failures);
const musicNow = () => page.evaluate(() => window.ainaion.state().music);
const home = await page.evaluate(() => window.ainaion.state().position);
const goHome = () => page.evaluate((position) => window.ainaion.standAt(position), home);
const staysUntil = async (isSo) => {
  for (let stay = 0; stay < MOST_STAYS; stay++) {
    await page.evaluate((seconds) => window.ainaion.advance(seconds), STAYS);
    if (isSo((await musicNow()).piece)) return true;
  }
  return false;
};
const ontoTheStairs = async () => {
  await pick('temple');
  await play(1);
  await page.evaluate(() => {
    const METRES = 110;
    const { position, gaze } = window.ainaion.state();
    const height = Math.hypot(...position);
    const along = gaze.reduce((sum, value, axis) => sum + (value * position[axis]) / height, 0);
    const out = gaze.map((value, axis) => (along * position[axis]) / height - value);
    const length = Math.hypot(...out);
    window.ainaion.standAt(position.map((value, axis) => value + (out[axis] / length) * METRES), out);
  });
};
const ontoVoluna = async (place) => {
  await page.evaluate(() => window.ainaion.roots().open());
  await page.waitForFunction(() => window.ainaion.roots().isOpen, { timeout: VOLUNA_MILLISECONDS });
  await pick(place);
};
const VISITS = [
  ['a sanctuary', () => pick('ruins'), ['cathedral']],
  ['the rocks', () => pick('rock'), ['flute']],
  ['the dunes', () => pick('sand'), ['gymnopedie']],
  ['the snow', () => pick('snow'), ['footsteps']],
  ['the dark pole', () => pick('tree'), ['steppe']],
  ['the temple stairs', ontoTheStairs, ['chant', 'steppe']],
  ['the caves', () => pick('cave'), ['caves']],
  ['the prairie', () => ontoVoluna('prairie'), ['prairie']],
  ['the rift', () => ontoVoluna('roots'), ['rift']],
];
try {
  for (const [place, go, pieces] of VISITS) {
    await go();
    if (!(await staysUntil((piece) => pieces.includes(piece)))) {
      failures.push(`${place}: ${JSON.stringify(await musicNow())} plays, not ${pieces.join(' or ')}`);
      continue;
    }
    const sounds = await listenUntil(([, music]) => music > HEARD_ABOVE, SOUNDS_WITHIN);
    if (sounds.second === null) failures.push(`${place}: its piece is silent, ${sounds.levels[1]} dB`);
    else console.log(`ok ${place}: ${(await musicNow()).piece} at ${sounds.levels[1].toFixed(0)} dB`);
    await goHome();
    const isOver = await staysUntil((piece) => piece === null);
    await play(SOUNDS_WITHIN);
    const returns = await listenUntil(([, music]) => music > HEARD_ABOVE, SOUNDS_WITHIN);
    if (!isOver || returns.second === null) failures.push(`${place}: the music did not come back, ${JSON.stringify(await musicNow())}`);
  }
} catch (error) {
  failures.push(error.message);
}
failures.forEach((failure) => console.log(`FAIL ${failure}`));
if (!failures.length) console.log('ok every old piece plays at its place and gives the music back');
await close();
process.exitCode = failures.length ? 1 : 0;
