/** @central The slopes of a planet: mountains with soft peaks, and faults. `softRanges` lays one kind of mountain over a whole planet, so no range looks like it came from somewhere else: rounded crests that branch, hollows worn between them, and flanks gentle enough for grass from foot to peak. `faults` breaks the ground along winding lines and lifts one side by up to `lifts` metres over `runs` metres. A fault is an ordinary slope where it lifts little and a cliff where it lifts much; the rift is the same break pulled open. A river that comes to one has to fall. Both fade out where `where` is 0. */
import { length, tangentPart, type Vec3 } from '../math/vec3.ts';
import { fbm3, gradientNoise3, gradientNoiseDerivative3, smoothstep } from './noise.ts';
import { type Reading, type Reshape, twin } from './planet-recipe.ts';

export interface Ranges {
  readonly tall: number;
  readonly countryMetres: number;
  readonly countryFrom: readonly [number, number];
  readonly crestMetres: number;
  readonly round: number;
  readonly wornMetres: number;
  readonly worn: number;
  readonly salt: number;
}

export interface Faults {
  readonly lifts: number;
  readonly runs: number;
  readonly lineMetres: number;
  readonly liftMetres: number;
  readonly salt: number;
}

const FLATTEST = 0.05;
const f = (value: number): string => value.toFixed(7);

export function softRanges({ tall, countryMetres, countryFrom, crestMetres, round, wornMetres, worn, salt }: Ranges, radius: number, where: Reading): Reshape {
  const measure = (height: number, up: Vec3, seed: number): number => {
    const share = where.measure(up, seed);
    if (share <= 0) return height;
    const at = (metres: number, turn: number): number => gradientNoise3((up[0] * radius) / metres, (up[1] * radius) / metres, (up[2] * radius) / metres, seed + salt + turn);
    const country = smoothstep(...countryFrom, at(countryMetres, 0)) * share;
    if (country <= 0) return height;
    const crest = 1 + round - Math.sqrt(at(crestMetres, 1) ** 2 * 4 + round * round);
    const hollows = fbm3((up[0] * radius) / wornMetres, (up[1] * radius) / wornMetres, (up[2] * radius) / wornMetres, seed + salt + 2, 3);
    return height + tall * country * Math.max(0, crest) * (1 + worn * hollows);
  };
  return twin('softlyRanged', measure, (seed) => `
fn softlyRanged(height: f32, up: vec3f) -> f32 {
  let share = ${where.called}(up);
  if (share <= 0.0) {
    return height;
  }
  let p = up * ${f(radius)};
  let country = smoothstep(${f(countryFrom[0])}, ${f(countryFrom[1])}, gradientNoise3(p / ${f(countryMetres)}, ${(seed + salt) >>> 0}u)) * share;
  if (country <= 0.0) {
    return height;
  }
  let line = gradientNoise3(p / ${f(crestMetres)}, ${(seed + salt + 1) >>> 0}u);
  let crest = ${f(1 + round)} - sqrt(line * line * 4.0 + ${f(round * round)});
  let hollows = fbm3(p / ${f(wornMetres)}, ${(seed + salt + 2) >>> 0}u, 3u);
  return height + ${f(tall)} * country * max(0.0, crest) * (1.0 + ${f(worn)} * hollows);
}
`, [where]);
}

export function faults({ lifts, runs, lineMetres, liftMetres, salt }: Faults, radius: number, where: Reading): Reshape {
  const measure = (height: number, up: Vec3, seed: number): number => {
    const share = where.measure(up, seed);
    if (share <= 0) return height;
    const [value, ...steep] = gradientNoiseDerivative3((up[0] * radius) / lineMetres, (up[1] * radius) / lineMetres, (up[2] * radius) / lineMetres, seed + salt);
    const metres = (value * lineMetres) / Math.max(length(tangentPart(steep, up)), FLATTEST);
    const lift = lifts * smoothstep(-0.25, 0.3, gradientNoise3((up[0] * radius) / liftMetres, (up[1] * radius) / liftMetres, (up[2] * radius) / liftMetres, seed + salt + 1));
    return height + share * lift * smoothstep(-runs / 2, runs / 2, metres);
  };
  return twin('liftedByFaults', measure, (seed) => `
fn liftedByFaults(height: f32, up: vec3f) -> f32 {
  let share = ${where.called}(up);
  if (share <= 0.0) {
    return height;
  }
  let p = up * ${f(radius)};
  let line = gradientNoiseDerivative3(p / ${f(lineMetres)}, ${(seed + salt) >>> 0}u);
  let metres = line.x * ${f(lineMetres)} / max(length(line.yzw - up * dot(line.yzw, up)), ${f(FLATTEST)});
  let lift = ${f(lifts)} * smoothstep(-0.25, 0.3, gradientNoise3(p / ${f(liftMetres)}, ${(seed + salt + 1) >>> 0}u));
  return height + share * lift * smoothstep(${f(-runs / 2)}, ${f(runs / 2)}, metres);
}
`, [where]);
}
