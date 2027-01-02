/** @central How many steps a look takes through air. A march spreads its steps over the whole way, so a wall three metres off used to cost as much as the far end of a valley. Here a step is never longer than it is on the longest way (`whole`), and a short way takes no more steps than that needs. `marchSteps` is the same rule on the processor, `marchStepsWgsl` writes it for a shader, and both end in a number between `least` and `most`. */
import { f } from './wgsl-values.ts';

export interface March {
  readonly whole: number;
  readonly least: number;
  readonly most: number;
}

export const marchSteps = (metres: number, { whole, least, most }: March): number => Math.min(most, Math.max(least, Math.ceil((metres * most) / whole)));

export const marchStepsWgsl = (metres: string, { whole, least, most }: March): string => `clamp(i32(ceil((${metres}) * ${f(most / whole)})), ${least}, ${most})`;
