/** @central A square piece of a planet laid flat, on which rivers and paths are found and measured. `x` runs along `ahead` and `z` along `aside`, in metres from the middle; the ants walk on its even net of places. The graphics card lays a direction flat by the same formula. */
import { add, dot, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import type { Flat } from '../woodland/stream.ts';

export interface NetPlan {
  readonly half: number;
  readonly step: number;
  readonly middle?: Flat;
}

export interface Country extends NetPlan {
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly aside: Vec3;
  readonly radius: number;
}

export interface Net {
  readonly side: number;
  readonly places: number;
  readonly flatOf: (place: number) => Flat;
  readonly placeAt: (at: Flat) => number;
  readonly beside: (place: number) => readonly number[];
}

const LEAST_RISE = 0.8;
const AROUND = [-1, 0, 1].flatMap((row) => [-1, 0, 1].map((column) => [column, row] as const)).filter(([column, row]) => column !== 0 || row !== 0);
const f = (value: number): string => value.toFixed(7);
const written = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

export function flatIn({ up, ahead, aside, radius }: Country, direction: Vec3): Flat | undefined {
  const rise = dot(direction, up);
  return rise < LEAST_RISE ? undefined : [(dot(direction, ahead) / rise) * radius, (dot(direction, aside) / rise) * radius];
}

export const directionIn = ({ up, ahead, aside, radius }: Country, [x, z]: Flat): Vec3 => normalize(add(scale(up, radius), add(scale(ahead, x), scale(aside, z))));

export const countryWgsl = ({ up, ahead, aside, radius }: Country, called = 'flatInCountry'): string => `
fn ${called}(direction: vec3f) -> vec2f {
  let rise = dot(direction, ${written(up)});
  if (rise < ${f(LEAST_RISE)}) {
    return vec2f(1e6);
  }
  return vec2f(dot(direction, ${written(ahead)}), dot(direction, ${written(aside)})) / rise * ${f(radius)};
}
`;

export function netOver({ half, step, middle: [midX, midZ] = [0, 0] }: NetPlan): Net {
  const side = Math.floor((2 * half) / step) + 1;
  const onNet = (value: number): number => Math.max(0, Math.min(side - 1, Math.round((value + half) / step)));
  return {
    side,
    places: side * side,
    flatOf: (place) => [(place % side) * step - half + midX, Math.floor(place / side) * step - half + midZ],
    placeAt: ([x, z]) => onNet(z - midZ) * side + onNet(x - midX),
    beside: (place) => {
      const [column, row] = [place % side, Math.floor(place / side)];
      return AROUND.map(([i, j]) => [column + i, row + j] as const).filter(([i, j]) => i >= 0 && j >= 0 && i < side && j < side).map(([i, j]) => j * side + i);
    },
  };
}
