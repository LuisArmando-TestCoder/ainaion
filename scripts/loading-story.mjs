/** @central Writes the loading story into the page while it is built, as markup and style alone. Each letter is a cell that holds its Yarndings sign, drawn from the same stitches as the walls of the caves, and the same letter in Orbitron. All cells of one letter in one line share a score, so equal signs turn together and a keen eye can read the alphabet out of them; letters the story has already taught turn later, and stay a riddle for longer. */
import { readFile } from 'node:fs/promises';
import { LINE_SECONDS, LOADING_STORY } from '../src/app/loading-story.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { YARNDINGS } from '../src/engine/world/script/yarndings.ts';
import { keyframesOf, LAST_LINE_SECONDS, writeScores } from './flicker.mjs';

const SEED = 20;
const SCORES = 16;
const STITCHES = 20;
const JITTER_SECONDS = 0.07;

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
    return `<p>${[...line].map(cellOf).join('')}</p>`;
  });
}

function styleOf({ passing, waiting }) {
  const ruleOf = (which, name) => (_, index) => `#story p${which} [data-score="${index}"] { --sign: ${name}-${index}-sign; --letter: ${name}-${index}-letter; }`;
  return [
    ...passing.map(ruleOf('', 'passing')),
    ...waiting.map(ruleOf(':last-child', 'waiting')),
    ...passing.flatMap((score, index) => keyframesOf(`passing-${index}`, score, LINE_SECONDS)),
    ...waiting.flatMap((score, index) => keyframesOf(`waiting-${index}`, score, LAST_LINE_SECONDS)),
  ].join('\n');
}

export async function loadingStory() {
  const signs = lettersOf(LOADING_STORY.join('')).sort().map(symbolOf).join('');
  const widest = Math.max(...LOADING_STORY.map((line) => line.length));
  const look = (await readFile('src/app/loading-story.css', 'utf8')).trimEnd();
  return {
    style: `${look}\n${styleOf(writeScores(SEED, SCORES))}`,
    markup: `<div id="story" role="img" aria-label="${LOADING_STORY.join('. ')}" style="--cells:${widest};--line-seconds:${LINE_SECONDS}s;--last-line-seconds:${LAST_LINE_SECONDS}s"><svg>${signs}</svg>${linesOf(createRng(SEED)).join('')}</div>`,
  };
}
