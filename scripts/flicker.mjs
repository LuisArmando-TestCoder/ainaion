/** @central How a letter flickers: a score is what one cell shows from moment to moment, nothing, the sign of Yarndings or the letter it stands for, and never two at once. Only opacity changes, always in a single step, so the browser can go on flickering while the script keeps the page busy. */
import { LINE_SECONDS } from '../src/app/loading-story.ts';
import { createRng } from '../src/engine/rng/rng.ts';

const NOTHING = 'nothing';
const SIGN = 'sign';
const LETTER = 'letter';

const ARRIVES = { from: 0.3, to: 0.6 };
const TURNS = { from: 1.1, to: 1.8 };
const RELAPSES = { from: 2.52, to: 2.82 };
const RELAPSE_SHARE = 0.4;
const BLINK_SECONDS = { from: 0.034, to: 0.12 };

const between = (rng, { from, to }) => from + (to - from) * rng();

function blinks(rng, start, shown) {
  let at = start;
  return shown.map((what) => {
    const moment = { at, shows: what };
    at += between(() => rng() ** 2, BLINK_SECONDS);
    return moment;
  });
}

const ARRIVALS = [[SIGN, NOTHING, SIGN], [SIGN, NOTHING, SIGN, NOTHING, SIGN], [SIGN]];
const TURNINGS = [
  [LETTER, SIGN, NOTHING, SIGN, LETTER, SIGN, LETTER],
  [NOTHING, SIGN, LETTER, NOTHING, LETTER],
  [LETTER, SIGN, LETTER, SIGN, LETTER, NOTHING, LETTER],
  [NOTHING, LETTER, SIGN, LETTER],
];
const RELAPSE = [SIGN, LETTER];

function told(rng, index, count) {
  const pick = (choices) => choices[Math.floor(rng() * choices.length)];
  const turnsAt = between(() => (index + 0.6 * rng()) / count, TURNS);
  return [
    { at: 0, shows: NOTHING },
    ...blinks(rng, between(rng, ARRIVES), pick(ARRIVALS)),
    ...blinks(rng, turnsAt, pick(TURNINGS)),
    ...(rng() < RELAPSE_SHARE ? blinks(rng, between(rng, RELAPSES), RELAPSE) : []),
  ];
}

export function writeScores(seed, count) {
  const rng = createRng(seed);
  return Array.from({ length: count }, (_, index) => told(rng, index, count));
}

const percent = (share) => `${Number((100 * share).toFixed(2))}%`;

function keyframesFor(name, score, layer) {
  const seen = score.map(({ at, shows }) => ({ at, opacity: Number(shows === layer) }));
  const changes = seen.filter(({ opacity }, index) => index === 0 || opacity !== seen[index - 1].opacity);
  const stays = { at: LINE_SECONDS, opacity: changes.at(-1).opacity };
  return `@keyframes ${name} { ${[...changes, stays].map(({ at, opacity }) => `${percent(at / LINE_SECONDS)} { opacity: ${opacity}; }`).join(' ')} }`;
}

export const keyframesOf = (name, score) => [keyframesFor(`${name}-sign`, score, SIGN), keyframesFor(`${name}-letter`, score, LETTER)];
