/** @central The loading story needs no script: only markup and style, one line at a time, and only opacity moves. Every sign on the page is compared stitch by stitch with the signs of the caves, and never shows together with its letter. scripts/verify-loading-story.mjs compares them with the font itself. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { keyframesOf, LAST_LINE_SECONDS, type Score, writeScores } from '../scripts/flicker.mjs';
import { lettersOf, loadingStory } from '../scripts/loading-story.mjs';
import { breathAfter, LINE_SECONDS, LOADING_STORY, showingOf } from '../src/app/loading-story.ts';
import { YARNDINGS } from '../src/engine/world/script/yarndings.ts';

const { style, markup } = await loadingStory();
const page = readFileSync('src/app/index.html', 'utf8');
const LARGEST_PAGE_SHARE = 64 * 1024;
const LONGEST_LINE = 26;
const { passing, waiting } = writeScores(20, 16);
const SCORES: readonly (readonly [Score, number])[] = [...passing.map((score) => [score, LINE_SECONDS] as const), ...waiting.map((score) => [score, LAST_LINE_SECONDS] as const)];
const LATEST_START = 0.07;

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
  const lines = [...markup.matchAll(/<p>(.*?)<\/p>/g)].map(([, line]) => line!.replaceAll('<s></s>', ' ').replace(/<i [^>]*><svg><use href="#sign-(\w)"\/><\/svg><b>(\w)<\/b><\/i>/g, (_: string, sign: string, letter: string) => (sign === letter ? letter : '#')));
  assert.deepEqual(lines, LOADING_STORY);
});

test('equal letters of a line share a score, and different letters do not', () => {
  for (const [, line] of markup.matchAll(/<p>(.*?)<\/p>/g)) {
    const pairs = new Set([...line!.matchAll(/data-score="(\d+)".*?<b>(\w)/g)].map(([, score, letter]) => `${score} ${letter}`));
    assert.equal(pairs.size, new Set([...pairs].map((pair) => pair.split(' ')[0])).size);
    assert.equal(pairs.size, new Set([...pairs].map((pair) => pair.split(' ')[1])).size);
  }
});

test('a sign and its letter are never seen at once, and only opacity moves', () => {
  const opacities = (frames: string): readonly (readonly [number, number])[] => [...frames.matchAll(/([\d.]+)% \{ opacity: ([01]); \}/g)].map(([, at, opacity]) => [Number(at), Number(opacity)] as const);
  const seenAt = (frames: readonly (readonly [number, number])[], at: number): number => frames.findLast(([from]) => from <= at)![1];
  for (const [score, seconds] of SCORES) {
    const [sign, letter] = keyframesOf('x', score, seconds).map(opacities);
    for (const frames of [sign!, letter!]) assert.deepEqual(frames.map(([at]) => at), frames.map(([at]) => at).toSorted((one, other) => one - other));
    for (const [at] of [...sign!, ...letter!]) assert.ok(seenAt(sign!, at) + seenAt(letter!, at) <= 1, `both are seen at ${at}%`);
  }
  for (const [frames] of style.matchAll(/@keyframes [^{]+\{(?:[^{}]*\{[^}]*\})+/g)) assert.doesNotMatch(frames, /(?:transform|translate|filter|color|scale):/);
  assert.doesNotMatch(style, /filter|blur|transform/);
});

test('a line is over before the next one begins', () => {
  const firstSeen = Math.min(...SCORES.map(([score]) => score[1]!.at));
  for (const [score, seconds] of SCORES) {
    assert.equal(score.at(-1)!.shows, 'nothing');
    assert.ok(score.at(-1)!.at + LATEST_START <= seconds + firstSeen, `a letter stays ${score.at(-1)!.at.toFixed(2)} of ${seconds} s`);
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

test('the white room waits for the end of the line, and never longer than one line', () => {
  const wholeStory = LOADING_STORY.length * LINE_SECONDS;
  assert.equal(breathAfter(0.1), LINE_SECONDS);
  for (let told = 0; told < wholeStory; told += 0.05) assert.ok(breathAfter(told) >= told && breathAfter(told) - told <= LINE_SECONDS);
  assert.equal(breathAfter(wholeStory + 1), wholeStory + 1);
});

test('beginning again, when the story was already told, waits for the white room to be ready', () => {
  assert.equal(showingOf({ isWorldOpen: false, isRoomReady: false, isStoryOver: true }), 'nothing');
  assert.equal(showingOf({ isWorldOpen: false, isRoomReady: true, isStoryOver: true }), 'room');
});

test('the room waits for the story, and an open world waits for nothing', () => {
  assert.equal(showingOf({ isWorldOpen: false, isRoomReady: true, isStoryOver: false }), 'story');
  assert.equal(showingOf({ isWorldOpen: true, isRoomReady: false, isStoryOver: true }), 'world');
});
