/** @central How the ground lies round a foot, told along the ground and not across the map. From the foot a line walks outward on every side, always the same number of metres over whatever it meets, so it climbs a bank, follows a hollow, and goes over an edge and down its face. Wood that was grown for level ground is laid along these lines, and keeps its length on every slope. `laidOn` is the rule the shaders follow too (jungle-stands.wgsl.ts). */
import { add, length, sub, type Vec3 } from '../../math/vec3.ts';

export type GroundBelow = (x: number, y: number, z: number) => number;

export const GROUND_LAY = { turns: 20, steps: 14, metres: 26, level: 0.35, halvings: 7, folds: { full: 1, none: 10 }, unfolds: { rounds: 12, until: 1e-4 } } as const;
export const LAY_FLOATS = GROUND_LAY.turns * (GROUND_LAY.steps + 1) * 2;

type Place = readonly [out: number, high: number];

function stepOver(groundOut: (out: number, high: number) => number, [out, high]: Place, metres: number): Place {
  const risesTo = (over: number): number => groundOut(out + over, high) - high;
  const ahead = risesTo(metres);
  if (Math.abs(ahead) < metres * GROUND_LAY.level) {
    const along = metres / Math.hypot(metres, ahead);
    return [out + metres * along, high + ahead * along];
  }
  let [short, long] = [0, metres];
  for (let halving = 0; halving < GROUND_LAY.halvings; halving++) {
    const middle = (short + long) / 2;
    if (Math.hypot(middle, risesTo(middle)) < metres) short = middle;
    else long = middle;
  }
  const rises = risesTo(long);
  return [out + long, high + Math.sign(rises) * Math.min(Math.abs(rises), Math.sqrt(metres * metres - long * long))];
}

export function layRound([x, y, z]: Vec3, size: number, groundAt: GroundBelow): Float32Array<ArrayBuffer> {
  const { turns, steps, metres } = GROUND_LAY;
  const lay = new Float32Array(LAY_FLOATS);
  for (let turn = 0; turn < turns; turn++) {
    const [aside, along] = [Math.cos((turn / turns) * 2 * Math.PI), Math.sin((turn / turns) * 2 * Math.PI)];
    const groundOut = (out: number, high: number): number => groundAt(x + aside * out, y + high, z + along * out) - y;
    let place: Place = [0, 0];
    for (let step = 0; step <= steps; step++) {
      lay.set([place[0] / size, place[1] / size], (turn * (steps + 1) + step) * 2);
      if (step < steps) place = stepOver(groundOut, place, (metres / steps) * size);
    }
  }
  return lay;
}

export function joinedLays(lays: readonly Float32Array[]): Float32Array<ArrayBuffer> {
  const joined = new Float32Array(Math.max(1, lays.length) * LAY_FLOATS);
  lays.forEach((lay, index) => joined.set(lay, index * LAY_FLOATS));
  return joined;
}

const mixed = (one: number, other: number, share: number): number => one + (other - one) * share;

export function laidOn(lay: Float32Array, [x, y, z]: Vec3): Vec3 {
  const { turns, steps, metres, folds: { full, none } } = GROUND_LAY;
  if (y >= none) return [x, y, z];
  const out = Math.hypot(x, z);
  const round = ((Math.atan2(z, x) / (2 * Math.PI) + 1) % 1) * turns;
  const far = Math.min((out / metres) * steps, steps - 1e-3);
  const side = Math.floor(round);
  const step = Math.floor(far);
  const own = ((side % turns) * (steps + 1) + step) * 2;
  const beside = (((side + 1) % turns) * (steps + 1) + step) * 2;
  const turned = round - side;
  const beforeOut = mixed(lay[own]!, lay[beside]!, turned);
  const beforeUp = mixed(lay[own + 1]!, lay[beside + 1]!, turned);
  const over = mixed(lay[own + 2]!, lay[beside + 2]!, turned) - beforeOut;
  const up = mixed(lay[own + 3]!, lay[beside + 3]!, turned) - beforeUp;
  const long = Math.max(1e-4, Math.sqrt(over * over + up * up));
  const share = Math.max(0, Math.min(1, (y - full) / (none - full)));
  const folds = 1 - share * share * (3 - 2 * share);
  const laidOut = mixed(out, beforeOut + over * (far - step) - (y * up) / long, folds);
  const wide = laidOut / Math.max(out, 1e-4);
  return [x * wide, mixed(y, beforeUp + up * (far - step) + (y * over) / long, folds), z * wide];
}

export function unlaidFrom(lay: Float32Array, at: Vec3): Vec3 {
  const { rounds, until } = GROUND_LAY.unfolds;
  let grown = at;
  for (let round = 0; round < rounds; round++) {
    const misses = sub(at, laidOn(lay, grown));
    if (length(misses) < until) return grown;
    grown = add(grown, misses);
  }
  return grown;
}
