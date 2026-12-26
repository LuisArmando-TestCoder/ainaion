/** @central How a letter flickers: a score is what one cell shows from moment to moment, nothing, the sign of Yarndings or the letter it stands for, and never two at once. Only opacity changes, always in a single step, so the browser can go on flickering while the script keeps the page busy. */
import { LINE_SECONDS } from '../src/app/loading-story.ts';
import { createRng } from '../src/engine/rng/rng.ts';

const NOTHING = 'nothing';
const SIGN = 'sign';
const LETTER = 'letter';

export const LAST_LINE_SECONDS = 14.4;
const ARRIVES = { from: 0.04, to: 0.36 };
const TURNS = { from: 0.97, to: 2.05 };
const LEAVES_BEFORE_THE_END = { from: 0.38, to: 0.29 };
const RELAPSES_BEFORE_THE_END = { from: 0.83, to: 0.58 };
const RELAPSE_SHARE = 0.4;
const RELAPSES_WHILE_WAITING = 3;
const BLINK_SECONDS = { from: 0.034, to: 0.12 };
const LEAVING_BLINK_SECONDS = { from: 0.034, to: 0.07 };

const between = (rng, { from, to }) => from + (to - from) * rng();

function blinks(rng, start, shown, blinkSeconds = BLINK_SECONDS) {
  let at = start;
  return shown.map((what) => {
    const moment = { at, shows: what };
    at += between(() => rng() ** 2, blinkSeconds);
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
const DEPARTURES = [[NOTHING, LETTER, NOTHING], [SIGN, NOTHING, LETTER, NOTHING], [NOTHING], [SIGN, NOTHING, SIGN, NOTHING]];
const RELAPSE = [SIGN, LETTER];
const RELAPSE_IN_FULL = [SIGN, NOTHING, SIGN, LETTER];

function relapsesWhileWaiting(rng, seconds) {
  const { from, to } = { from: LINE_SECONDS, to: seconds - 1 };
  const share = (to - from) / RELAPSES_WHILE_WAITING;
  return Array.from({ length: RELAPSES_WHILE_WAITING }, (_, index) => blinks(rng, from + share * (index + 0.7 * rng()), RELAPSE_IN_FULL)).flat();
}

function told(rng, index, count, seconds) {
  const pick = (choices) => choices[Math.floor(rng() * choices.length)];
  const turnsAt = between(() => (index + 0.6 * rng()) / count, TURNS);
  const relapse = rng() < RELAPSE_SHARE ? blinks(rng, seconds - between(rng, RELAPSES_BEFORE_THE_END), RELAPSE) : [];
  return [
    { at: 0, shows: NOTHING },
    ...blinks(rng, between(rng, ARRIVES), pick(ARRIVALS)),
    ...blinks(rng, turnsAt, pick(TURNINGS)),
    ...(seconds > LINE_SECONDS ? relapsesWhileWaiting(rng, seconds) : []),
    ...relapse,
    ...blinks(rng, seconds - between(rng, LEAVES_BEFORE_THE_END), pick(DEPARTURES), LEAVING_BLINK_SECONDS),
  ];
}

export function writeScores(seed, count) {
  const rng = createRng(seed);
  const scoresLasting = (seconds) => Array.from({ length: count }, (_, index) => told(rng, index, count, seconds));
  return { passing: scoresLasting(LINE_SECONDS), waiting: scoresLasting(LAST_LINE_SECONDS) };
}

const percent = (share) => `${Number((100 * share).toFixed(2))}%`;

function keyframesFor(name, score, seconds, layer) {
  const seen = score.map(({ at, shows }) => ({ at, opacity: Number(shows === layer) }));
  const changes = seen.filter(({ opacity }, index) => index === 0 || opacity !== seen[index - 1].opacity);
  return `@keyframes ${name} { ${[...changes, { at: seconds, opacity: 0 }].map(({ at, opacity }) => `${percent(at / seconds)} { opacity: ${opacity}; }`).join(' ')} }`;
}

export const keyframesOf = (name, score, seconds) => [keyframesFor(`${name}-sign`, score, seconds, SIGN), keyframesFor(`${name}-letter`, score, seconds, LETTER)];
