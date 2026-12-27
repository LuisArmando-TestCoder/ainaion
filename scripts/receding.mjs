/** @central How the lines of the loading story slide away as if over a sphere. A line `rows` away from the middle keeps a share of its size, which falls fast at first and ever slower after, to one half at the first row and never below `least`. The way it has risen is the sum of the sizes passed, so each rise is shorter than the one before, and since the room between two lines shrinks exactly as the lines do, they can never touch. */
const RECEDES = { least: 0.2, atTheFirstRow: 0.5 };
const FADING = 1 - RECEDES.least;
const STEEPNESS = FADING / (RECEDES.atTheFirstRow - RECEDES.least) - 1;
const STEPS = [{ until: 2, by: 0.125 }, { until: 8, by: 0.5 }, { until: Infinity, by: 4 }];

export const shareOfSize = (rows) => RECEDES.least + FADING / (1 + STEEPNESS * rows);

export const rowsRisen = (rows) => RECEDES.least * rows + (FADING / STEEPNESS) * Math.log1p(STEEPNESS * rows);

function distancesUpTo(farthest) {
  const distances = [];
  for (let rows = 0; rows < farthest; rows += STEPS.find(({ until }) => rows < until).by) distances.push(rows);
  return [...distances, farthest];
}

export function recedingKeyframes(name, farthest) {
  const rounded = (value) => Number(value.toFixed(4));
  const frameAt = (rows) => {
    const away = Math.abs(rows);
    const drawnIn = rounded(Math.sign(rows) * (rowsRisen(away) - away));
    const share = rounded(shareOfSize(away));
    return `${rounded(50 - (50 * rows) / farthest)}% { translate: 0 calc(${drawnIn} * var(--row)); scale: ${share}; opacity: ${share}; }`;
  };
  const distances = distancesUpTo(farthest);
  const below = distances.toReversed();
  const above = distances.slice(1).map((rows) => -rows);
  return `@keyframes ${name} { ${[...below, ...above].map(frameAt).join(' ')} }`;
}
