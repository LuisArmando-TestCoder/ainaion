/** @central Small rifts: the ground breaks along winding lines, as at the great rift, and there the break is pulled open. Its floor sinks up to `deep` metres and its walls are `wall` metres of slope, so it is a slope exaggerated until one cannot walk it. A rift narrows to nothing at both ends. `toEdge` is how far a place lies from the edge, below 0 over the gap, and `alongOf` is the way the rift runs; the paths ask for both when they look for a place for a bridge. */
import { cross, length, normalize, tangentPart, type Vec3 } from '../math/vec3.ts';
import { gradientNoise3, gradientNoiseDerivative3, smoothstep } from './noise.ts';
import { type Reading, type Reshape, twin } from './planet-recipe.ts';

export interface Rifts {
  readonly half: number;
  readonly deep: number;
  readonly wall: number;
  readonly lineMetres: number;
  readonly openMetres: number;
  readonly opens: readonly [number, number];
  readonly salt: number;
}

export interface RiftsLand {
  readonly level: Reshape;
  readonly toEdge: (up: Vec3, seed: number) => number;
  readonly alongOf: (up: Vec3, seed: number) => Vec3;
}

export const NO_RIFT = 1e3;
const FLATTEST = 0.05;
const f = (value: number): string => value.toFixed(7);

export function riftsLand({ half, deep, wall, lineMetres, openMetres, opens, salt }: Rifts, radius: number, where: Reading): RiftsLand {
  const lineAt = (up: Vec3, seed: number): readonly [number, Vec3] => {
    const [value, ...steep] = gradientNoiseDerivative3((up[0] * radius) / lineMetres, (up[1] * radius) / lineMetres, (up[2] * radius) / lineMetres, seed + salt);
    return [value, tangentPart(steep, up)];
  };
  const openAt = (up: Vec3, seed: number): number => smoothstep(...opens, gradientNoise3((up[0] * radius) / openMetres, (up[1] * radius) / openMetres, (up[2] * radius) / openMetres, seed + salt + 1)) * where.measure(up, seed);
  const read = (up: Vec3, seed: number): { readonly toEdge: number; readonly open: number } => {
    const open = openAt(up, seed);
    if (open <= 0) return { toEdge: NO_RIFT, open };
    const [value, steep] = lineAt(up, seed);
    return { toEdge: (Math.abs(value) * lineMetres) / Math.max(length(steep), FLATTEST) - half * open, open };
  };
  return {
    toEdge: (up, seed) => read(up, seed).toEdge,
    alongOf: (up, seed) => normalize(cross(lineAt(up, seed)[1], up)),
    level: twin('riftOpened', (height, up, seed) => {
      const { toEdge, open } = read(up, seed);
      return height - deep * Math.sqrt(open) * (1 - smoothstep(-wall, 0, toEdge));
    }, (seed) => `
fn riftOpened(height: f32, up: vec3f) -> f32 {
  let p = up * ${f(radius)};
  let open = smoothstep(${opens.map(f).join(', ')}, gradientNoise3(p / ${f(openMetres)}, ${(seed + salt + 1) >>> 0}u)) * ${where.called}(up);
  if (open <= 0.0) {
    return height;
  }
  let line = gradientNoiseDerivative3(p / ${f(lineMetres)}, ${(seed + salt) >>> 0}u);
  let toEdge = abs(line.x) * ${f(lineMetres)} / max(length(line.yzw - up * dot(line.yzw, up)), ${f(FLATTEST)}) - ${f(half)} * open;
  return height - ${f(deep)} * sqrt(open) * (1.0 - smoothstep(${f(-wall)}, 0.0, toEdge));
}
`, [where]),
  };
}
