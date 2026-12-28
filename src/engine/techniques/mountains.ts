/** @central The slopes of a planet: mountains with soft peaks. `softRanges` lays one kind of mountain over a whole planet, so no range looks like it came from somewhere else: rounded crests that branch, hollows worn between them, and flanks gentle enough for grass from foot to peak. It fades out where `where` is 0. `erodedRanges` lays the other kind, high and bare: every fold wears down the finer folds on its flanks, as running water does, so ridges stay sharp, valleys run smooth between them and only the heights are left for snow. */
import type { Vec3 } from '../math/vec3.ts';
import { erodedFbm3, fbm3, gradientNoise3, smoothstep } from '../world/noise.ts';
import { type Reading, type Reshape, twin } from '../world/planet-recipe.ts';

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

export interface ErodedRanges {
  readonly tall: number;
  readonly foldMetres: number;
  readonly folds: number;
  readonly erosion: number;
  readonly foot: number;
  readonly sharp: number;
  readonly salt: number;
}

export function erodedRanges({ tall, foldMetres, folds, erosion, foot, sharp, salt }: ErodedRanges, radius: number, where: Reading): Reshape {
  const measure = (height: number, up: Vec3, seed: number): number => {
    const share = where.measure(up, seed);
    if (share <= 0) return height;
    const [x, y, z] = [up[0] * radius, up[1] * radius, up[2] * radius];
    const folded = erodedFbm3(x / foldMetres, y / foldMetres, z / foldMetres, seed + salt, folds, erosion) * 0.5 + 0.5;
    return height + tall * share * (Math.max(0, folded - foot) / (1 - foot)) ** sharp;
  };
  return twin('erodedRanged', measure, (seed) => `
fn erodedRanged(height: f32, up: vec3f) -> f32 {
  let share = ${where.called}(up);
  if (share <= 0.0) {
    return height;
  }
  let p = up * ${f(radius)};
  let folded = erodedFbm3(p / ${f(foldMetres)}, ${(seed + salt) >>> 0}u, ${folds}u, ${f(erosion)}) * 0.5 + 0.5;
  return height + ${f(tall)} * share * pow(max(folded - ${f(foot)}, 0.0) / ${f(1 - foot)}, ${f(sharp)});
}
`, [where]);
}
