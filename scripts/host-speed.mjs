const ROUNDS = 9;
const STEPS = 40_000_000;

function spin() {
  const started = process.hrtime.bigint();
  let total = 0;
  for (let step = 1; step <= STEPS; step++) total += Math.sqrt(step) * 1.0000001;
  return total > 0 ? Number(process.hrtime.bigint() - started) / 1e6 : Infinity;
}

export function hostMilliseconds() {
  return Math.min(...Array.from({ length: ROUNDS }, spin));
}
