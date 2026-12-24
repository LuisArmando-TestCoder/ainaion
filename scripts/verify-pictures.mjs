/** @central Fails when a menu picture stands still, jumps from one frame to the next, is empty, touches the edge of its place, uses any colour but white, or when the pictures of a full slide cost too much of a frame to paint. */
import { openPictures } from './picture-page.mjs';

const LIMITS = { leastChange: 0.12, mostJump: 14, leastCovered: 0.04, frameMilliseconds: 2.5, picturesOnASlide: 13 };
const SOFTWARE_TAKES = 3;
const mostMilliseconds = LIMITS.frameMilliseconds * (process.platform === 'darwin' ? 1 : SOFTWARE_TAKES);
const WATCHED = { seconds: 14, from: 100, side: 48, paintedSide: 320 };

const { page, close } = await openPictures();
const count = await page.evaluate(() => window.pictures.length);
const watchOne = (which) => page.evaluate(({ seconds, from, side, which }) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: side, height: side });
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  const seen = (paint, at) => (paint(pen, side, at), pen.getImageData(0, 0, side, side).data);
  const change = (one, other) => one.reduce((sum, value, index) => sum + Math.abs(value - other[index]), 0) / one.length;
  const { name, isHeld, paint } = window.pictures[which];
  let before = seen(paint, from);
  const first = before;
  let [jump, jumpAt, far] = [0, 0, 0];
  for (let frame = 1; frame <= seconds * 30; frame++) {
    const now = seen(paint, from + frame / 30);
    const moved = change(now, before);
    if (moved > jump) [jump, jumpAt] = [moved, frame / 30];
    if (frame % 30 === 0) far = Math.max(far, change(now, first));
    before = now;
  }
  const pixels = Array.from({ length: side * side }, (_, index) => [...before.slice(index * 4, index * 4 + 4)]);
  const isAtEdge = (index) => index < side || index >= side * (side - 1) || index % side === 0 || index % side === side - 1;
  const drawn = pixels.filter(([, , , cover]) => cover > 40);
  return { name, isHeld, jump, jumpAt, far, covered: drawn.length / pixels.length, isColoured: drawn.some(([red, green, blue]) => Math.min(red, green, blue) < 245), isCut: pixels.some(([, , , cover], index) => cover > 40 && isAtEdge(index)) };
}, { ...WATCHED, which });
const watched = [];
for (let which = 0; which < count; which++) watched.push(await watchOne(which));

const timeOne = (which) => page.evaluate(({ paintedSide, which }) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: paintedSide, height: paintedSide });
  const pen = canvas.getContext('2d');
  const { name, paint } = window.pictures[which];
  const milliseconds = window.elapsedMilliseconds(() => {
    for (let frame = 0; frame < 60; frame++) paint(pen, paintedSide, frame / 60);
    pen.getImageData(0, 0, 1, 1);
  });
  return { name, milliseconds: milliseconds / 60 };
}, { ...WATCHED, which });
const spent = [];
for (let which = 0; which < count; which++) spent.push(await timeOne(which));
await close();

const dearest = [...spent].sort((a, b) => b.milliseconds - a.milliseconds);
const slide = dearest.slice(0, LIMITS.picturesOnASlide).reduce((sum, { milliseconds }) => sum + milliseconds, 0);
const problems = [
  ...watched.filter(({ far, isHeld }) => !isHeld && far < LIMITS.leastChange).map(({ name, far }) => `${name} hardly moves (${far.toFixed(2)})`),
  ...watched.filter(({ jump }) => jump > LIMITS.mostJump).map(({ name, jump, jumpAt }) => `${name} jumps by ${jump.toFixed(1)} after ${jumpAt.toFixed(2)} s`),
  ...watched.filter(({ covered }) => covered < LIMITS.leastCovered).map(({ name, covered }) => `${name} is nearly empty (${covered.toFixed(3)})`),
  ...watched.filter(({ isColoured }) => isColoured).map(({ name }) => `${name} is not white`),
  ...watched.filter(({ isCut }) => isCut).map(({ name }) => `${name} touches the edge of its place`),
  ...(slide > mostMilliseconds ? [`the ${LIMITS.picturesOnASlide} dearest pictures take ${slide.toFixed(2)} ms a frame, limit ${mostMilliseconds}`] : []),
];
console.log(`${watched.length} pictures; liveliest frame ${Math.max(...watched.map(({ jump }) => jump)).toFixed(1)}; dearest ${dearest.slice(0, 3).map(({ name, milliseconds }) => `${name} ${milliseconds.toFixed(2)} ms`).join(', ')}; a slide of the dearest ${slide.toFixed(2)} ms`);
problems.forEach((problem) => console.log(`FAIL ${problem}`));
if (process.argv.includes('--each')) watched.sort((a, b) => b.jump - a.jump).slice(0, 14).forEach(({ name, jump, far }) => console.log(name, jump.toFixed(2), far.toFixed(2)));
process.exit(problems.length ? 1 : 0);
