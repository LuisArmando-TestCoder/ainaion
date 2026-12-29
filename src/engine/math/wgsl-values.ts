/** @central How numbers from tables are written into shader text. */
export const f = (value: number): string => value.toFixed(4);
export const vec3 = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;
export const pair = ([from, to]: readonly [number, number]): string => `vec2f(${f(from)}, ${f(to)})`;
