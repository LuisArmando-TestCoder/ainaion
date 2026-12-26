/** @central Fails when the music stays silent after an old piece has ended. The recording runs on the clock of the ear, the world on its own, which stops in the menu and in a hidden page and falls behind on a slow machine. Here the flute begins among the rocks, the world stands still until the recording is over, and the song of the place must be heard again. */
import { OLD_PIECES } from '../src/engine/music/index.ts';
import { listenToPage } from './heard-page.mjs';

const HEARD_ABOVE = -70;
const BEGINS_WITHIN = 12;
const RETURNS_WITHIN = 10;
const failures = [];
const { page, pick, play, listenUntil, close } = await listenToPage(failures);
const pieceNow = () => page.evaluate(() => window.ainaion.state().music.piece);
const standStill = (seconds) => page.evaluate(async (lasts) => {
  const { advance } = window.ainaion;
  window.ainaion.advance = () => {};
  const levels = await window.play(lasts);
  window.ainaion.advance = advance;
  return levels;
}, seconds);

try {
  await pick('rock');
  const { second } = await listenUntil(async ([, music]) => (await pieceNow()) === 'flute' && music > HEARD_ABOVE, BEGINS_WITHIN);
  if (second === null) failures.push('the flute did not begin among the rocks');
  await standStill(OLD_PIECES.flute.seconds);
  const after = [];
  for (let passed = 0; passed < RETURNS_WITHIN; passed += 2) after.push((await standStill(2))[1]);
  console.log(`after the recording, with the world standing still: ${after.map((level) => level.toFixed(0)).join(' ')} dB`);
  if (Math.max(...after) < HEARD_ABOVE) failures.push('the music is silent once the recording has ended');
  const moving = await play(2);
  if (moving[1] < HEARD_ABOVE) failures.push(`the music is silent when the world moves on, ${moving[1].toFixed(0)} dB, piece ${await pieceNow()}`);
} catch (error) {
  failures.push(error.message);
}
failures.forEach((failure) => console.log(`FAIL ${failure}`));
if (!failures.length) console.log('ok the song returns when a recording ends, even while the world stands still');
await close();
process.exitCode = failures.length ? 1 : 0;
