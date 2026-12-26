/** @central Fails when a drip or a bubble sounds while a sanctuary leaves the sea, or when its waterfall is loud or is lost in the sound of the sea. It goes to the ruins in the built page, stands still and hears the real output; every drip and bubble is a short buffer made for it alone, so the page counts them. */
import { listenToPage } from './heard-page.mjs';

const RISES_WITHIN = 40;
const HEARS_SECONDS = 12;
const CALM_SECONDS = 25;
const WATERFALL = { aboveTheSea: 3, most: -30 };
const failures = [];

const { page, play, pick, close, listenUntil } = await listenToPage(failures);
const stateOf = () => page.evaluate(() => window.ainaion.state().pouring);
try {
  await page.evaluate(() => {
    window.bubbles = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...given) {
      if (!this.loop && this.buffer?.numberOfChannels === 1 && this.buffer.duration < 1) window.bubbles.push(this.buffer.duration);
      return start.apply(this, given);
    };
  });
  await pick('ruins');
  const rising = await listenUntil(async () => (await stateOf()) > 0.5, RISES_WITHIN);
  if (rising.second === null) throw new Error('the sanctuary did not rise');
  await page.evaluate(() => window.bubbles.splice(0));
  const levels = [];
  for (let second = 0; second < HEARS_SECONDS && (await stateOf()) > 0.5; second++) levels.push((await play(1))[0]);
  const bubbles = await page.evaluate(() => window.bubbles.length);
  const loudest = Math.max(...levels);
  const calm = await listenUntil(async () => (await stateOf()) < 0.01, CALM_SECONDS);
  const sea = (await play(2))[0];
  if (calm.second === null) failures.push('the waterfall does not end');
  if (bubbles > 0) failures.push(`${bubbles} drips and bubbles in ${levels.length} s`);
  if (loudest < sea + WATERFALL.aboveTheSea || loudest > WATERFALL.most) failures.push(`the waterfall is at ${loudest.toFixed(1)} dB over a sea of ${sea.toFixed(1)} dB`);
  console.log(`${bubbles} drips and bubbles in ${levels.length} s, the world at ${levels.map((level) => level.toFixed(0)).join(' ')} dB, afterwards at ${sea.toFixed(0)} dB`);
} catch (error) {
  failures.push(error.message);
}
failures.forEach((failure) => console.log(`FAIL ${failure}`));
if (!failures.length) console.log('ok only a soft waterfall sounds when a sanctuary rises');
await close();
process.exitCode = failures.length ? 1 : 0;
