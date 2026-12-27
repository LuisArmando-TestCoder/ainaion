/** @central Writes the loading story into the page while it is built, as markup and style alone. Each letter is a cell that holds its Yarndings sign, drawn from the same stitches as the walls of the caves, and the same letter in Orbitron. All cells of one letter in one line share a score, so equal signs turn together and a keen eye can read the alphabet out of them; letters the story has already taught turn later, and stay a riddle for longer. The page that holds the lines grows by one line as each begins, and a mark at its foot, to which the scrolling is snapped, carries the reader along; who scrolls back to an older line is held by that line instead. */
import { readFile } from 'node:fs/promises';
import { LINE_SECONDS, LOADING_STORY, STORY_SECONDS } from '../src/app/loading-story.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { YARNDINGS } from '../src/engine/world/script/yarndings.ts';
import { keyframesOf, writeScores } from './flicker.mjs';
import { recedingKeyframes } from './receding.mjs';

const SEED = 20;
const SCORES = 16;
const STITCHES = 20;
const JITTER_SECONDS = 0.07;
const RISE_SECONDS = 1.4;
const RISE_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const FARTHEST_ROWS = LOADING_STORY.length - 1;

export const lettersOf = (text) => [...new Set(text.replaceAll(' ', ''))];

export function stitchedPath({ across, rows }) {
  const inset = Math.floor((STITCHES - across) / 2);
  return rows.split(' ').flatMap((row, down) => {
    const stitches = Number.parseInt(row, 16).toString(2).padStart(STITCHES, '0');
    return [...stitches.matchAll(/1+/g)].map(({ 0: run, index }) => `M${index + inset} ${down}h${run.length}v1h-${run.length}z`);
  }).join('');
}

function shuffled(rng, letters) {
  return letters.map((letter) => ({ letter, order: rng() })).sort((one, other) => one.order - other.order).map(({ letter }) => letter);
}

function scoresByLetter(rng, line, taught) {
  const letters = lettersOf(line);
  const inTurn = [...shuffled(rng, letters.filter((letter) => !taught.has(letter))), ...shuffled(rng, letters.filter((letter) => taught.has(letter)))];
  return new Map(inTurn.map((letter, index) => [letter, Math.floor((index * SCORES) / inTurn.length)]));
}

const symbolOf = (letter) => `<symbol id="sign-${letter}" viewBox="0 0 ${STITCHES} ${STITCHES}"><path d="${stitchedPath(YARNDINGS[letter])}"/></symbol>`;

function linesOf(rng) {
  const taught = new Set();
  return LOADING_STORY.map((line, index) => {
    const scores = scoresByLetter(rng, line, taught);
    lettersOf(line).forEach((letter) => taught.add(letter));
    const cellOf = (letter) => {
      if (letter === ' ') return '<s></s>';
      const starts = (index * LINE_SECONDS + JITTER_SECONDS * rng()).toFixed(2);
      return `<i data-score="${scores.get(letter)}" style="--starts:${starts}s"><svg><use href="#sign-${letter}"/></svg><b>${letter}</b></i>`;
    };
    const restsFrom = (index + 1) * LINE_SECONDS + RISE_SECONDS;
    return `<p style="--rests-from:${restsFrom}s"><span>${[...line].map(cellOf).join('')}</span></p>`;
  });
}

function growing() {
  const at = (seconds) => `${Number(((100 * seconds) / STORY_SECONDS).toFixed(3))}%`;
  const tall = (lines) => `height: calc(100cqh + ${lines} * var(--row));`;
  const rises = LOADING_STORY.slice(1).flatMap((_, index) => {
    const begins = (index + 1) * LINE_SECONDS;
    return [`${at(begins)} { ${tall(index)} animation-timing-function: ${RISE_EASE}; }`, `${at(begins + RISE_SECONDS)} { ${tall(index + 1)} }`];
  });
  return `@keyframes story-grows { 0% { ${tall(0)} } ${rises.join(' ')} 100% { ${tall(FARTHEST_ROWS)} } }`;
}

function styleOf(scores) {
  return [
    ...scores.map((_, index) => `#story [data-score="${index}"] { --sign: score-${index}-sign; --letter: score-${index}-letter; }`),
    ...scores.flatMap((score, index) => keyframesOf(`score-${index}`, score)),
    growing(),
    recedingKeyframes('story-recedes', FARTHEST_ROWS),
  ].join('\n');
}

export async function loadingStory() {
  const signs = lettersOf(LOADING_STORY.join('')).sort().map(symbolOf).join('');
  const widest = Math.max(...LOADING_STORY.map((line) => line.length));
  const look = (await readFile('src/app/loading-story.css', 'utf8')).trimEnd();
  return {
    style: `${look}\n${styleOf(writeScores(SEED, SCORES))}`,
    markup: `<div id="story" tabindex="0" role="img" aria-label="${LOADING_STORY.join('. ')}" style="--cells:${widest};--line-seconds:${LINE_SECONDS}s;--story-seconds:${STORY_SECONDS}s;--farthest:${FARTHEST_ROWS}"><svg>${signs}</svg><div><u></u>${linesOf(createRng(SEED)).join('')}</div></div>`,
  };
}
