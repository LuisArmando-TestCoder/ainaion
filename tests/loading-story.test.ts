/** @central The loading story needs no script: only markup and style, every line stays, and letters move only by opacity. Every sign on the page is compared stitch by stitch with the signs of the caves, and never shows together with its letter. scripts/verify-loading-story.mjs compares them with the font itself. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { keyframesOf, writeScores } from '../scripts/flicker.mjs';
import { lettersOf, loadingStory } from '../scripts/loading-story.mjs';
import { rowsRisen, shareOfSize } from '../scripts/receding.mjs';
import { LINE_SECONDS, LOADING_STORY, givesWayToRoom, showingOf, STORY_SECONDS } from '../src/app/loading-story.ts';
import { YARNDINGS } from '../src/engine/world/script/yarndings.ts';

const { style, markup } = await loadingStory();
const page = readFileSync('src/app/index.html', 'utf8');
const LARGEST_PAGE_SHARE = 160 * 1024;
const LONGEST_LINE = 26;
const SCORES = writeScores(20, 16);

function rowsDrawn(path: string): readonly string[] {
  const rows = Array.from({ length: 20 }, () => Array<number>(20).fill(0));
  for (const [, x, y, wide] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) rows[Number(y)]!.fill(1, Number(x), Number(x) + Number(wide));
  return rows.map((row) => row.join(''));
}

test('every sign is the one its letter has in the caves', () => {
  const symbols = new Map([...markup.matchAll(/<symbol id="sign-(\w)"[^>]*><path d="([^"]+)"/g)].map(([, letter, path]) => [letter!, path!]));
  assert.deepEqual([...symbols.keys()], lettersOf(LOADING_STORY.join('')).sort());
  for (const [letter, path] of symbols) {
    const { across, rows } = YARNDINGS[letter]!;
    const known = rows.split(' ').map((row) => `${'0'.repeat(Math.floor((20 - across) / 2))}${Number.parseInt(row, 16).toString(2).padStart(20, '0')}`.slice(0, 20));
    assert.deepEqual(rowsDrawn(path), known, `the sign of ${letter} is not its own`);
  }
});

test('each cell pairs a letter with its own sign, and the cells spell the story', () => {
  const lines = [...markup.matchAll(/<p [^>]*><span>(.*?)<\/span><\/p>/g)].map(([, line]) => line!.replaceAll('<s></s>', ' ').replace(/<i [^>]*><svg><use href="#sign-(\w)"\/><\/svg><b>(\w)<\/b><\/i>/g, (_: string, sign: string, letter: string) => (sign === letter ? letter : '#')));
  assert.deepEqual(lines, LOADING_STORY);
});

test('equal letters of a line share a score, and different letters do not', () => {
  for (const [, line] of markup.matchAll(/<p [^>]*><span>(.*?)<\/span><\/p>/g)) {
    const pairs = new Set([...line!.matchAll(/data-score="(\d+)".*?<b>(\w)/g)].map(([, score, letter]) => `${score} ${letter}`));
    assert.equal(pairs.size, new Set([...pairs].map((pair) => pair.split(' ')[0])).size);
    assert.equal(pairs.size, new Set([...pairs].map((pair) => pair.split(' ')[1])).size);
  }
});

test('a sign and its letter are never seen at once, and letters move only by opacity', () => {
  const opacities = (frames: string): readonly (readonly [number, number])[] => [...frames.matchAll(/([\d.]+)% \{ opacity: ([01]); \}/g)].map(([, at, opacity]) => [Number(at), Number(opacity)] as const);
  const seenAt = (frames: readonly (readonly [number, number])[], at: number): number => frames.findLast(([from]) => from <= at)![1];
  for (const score of SCORES) {
    const [sign, letter] = keyframesOf('x', score).map(opacities);
    for (const frames of [sign!, letter!]) assert.deepEqual(frames.map(([at]) => at), frames.map(([at]) => at).toSorted((one, other) => one - other));
    for (const [at] of [...sign!, ...letter!]) assert.ok(seenAt(sign!, at) + seenAt(letter!, at) <= 1, `both are seen at ${at}%`);
  }
  for (const [frames] of style.matchAll(/@keyframes score-[^{]+\{(?:[^{}]*\{[^}]*\})+/g)) assert.doesNotMatch(frames, /(?:transform|translate|filter|color|scale):/);
  assert.doesNotMatch(style, /filter|blur|transform/);
});

test('a line is whole before the next one begins, and stays', () => {
  for (const score of SCORES) {
    assert.deepEqual(score.map(({ at }) => at), score.map(({ at }) => at).toSorted((one, other) => one - other));
    assert.equal(score.at(-1)!.shows, 'letter');
    assert.ok(score.at(-1)!.at < LINE_SECONDS);
    assert.match(keyframesOf('x', score)[1], /100% \{ opacity: 1; \} \}$/);
  }
});

test('told lines shrink and rise ever less, to one half at the first row, and never touch', () => {
  const cellsInRow = Number(readFileSync('src/app/loading-story.css', 'utf8').match(/--row: calc\(([\d.]+) \* var\(--cell\)\)/)![1]);
  assert.equal(shareOfSize(0), 1);
  assert.ok(Math.abs(shareOfSize(1) - 0.5) < 1e-9);
  const rise = (row: number): number => rowsRisen(row + 1) - rowsRisen(row);
  const shrinks = (row: number): number => shareOfSize(row) - shareOfSize(row + 1);
  for (let row = 0; row < LOADING_STORY.length - 1; row++) {
    assert.ok(rise(row + 1) < rise(row) && shrinks(row + 1) < shrinks(row));
    assert.ok(rise(row) * cellsInRow > (shareOfSize(row) + shareOfSize(row + 1)) / 2, `lines ${row} and ${row + 1} rows away touch`);
  }
});

test('one part has one animation, because a browser gives up flickering on its own where two meet', () => {
  const look = readFileSync('src/app/loading-story.css', 'utf8');
  for (const [, given] of look.matchAll(/animation(?:-name)?: ([^;]+);/g)) assert.doesNotMatch(given!.replace(/\([^)]*\)/g, ''), /,/);
});

test('the story comes before the script, is light, and stays on one line', () => {
  assert.ok(page.indexOf('<!-- story -->') < page.indexOf('<script'));
  assert.doesNotMatch(markup, /<script|on\w+=/);
  assert.ok(style.length + markup.length < LARGEST_PAGE_SHARE);
  for (const line of LOADING_STORY) assert.ok(line.length <= LONGEST_LINE, `"${line}" makes the letters too small on a phone`);
});

test('the story is told whole and gives way to the white room only when everything is ready', () => {
  assert.ok(!givesWayToRoom({ isReady: true, isComingBack: false }, STORY_SECONDS - 0.1));
  assert.ok(!givesWayToRoom({ isReady: false, isComingBack: false }, 10 * STORY_SECONDS));
  assert.ok(givesWayToRoom({ isReady: true, isComingBack: false }, STORY_SECONDS));
  assert.ok(givesWayToRoom({ isReady: true, isComingBack: false }, null));
});

test('who comes back to a life already begun is never given the white room', () => {
  for (const told of [1, 10 * STORY_SECONDS, null]) assert.ok(!givesWayToRoom({ isReady: true, isComingBack: true }, told));
});

test('beginning again, when the story was already told, waits for the white room to be ready', () => {
  assert.equal(showingOf({ isWorldOpen: false, isRoomReady: false, isStoryOver: true }), 'nothing');
  assert.equal(showingOf({ isWorldOpen: false, isRoomReady: true, isStoryOver: true }), 'room');
});

test('the room waits for the story, and an open world waits for nothing', () => {
  assert.equal(showingOf({ isWorldOpen: false, isRoomReady: true, isStoryOver: false }), 'story');
  assert.equal(showingOf({ isWorldOpen: true, isRoomReady: false, isStoryOver: true }), 'world');
});
