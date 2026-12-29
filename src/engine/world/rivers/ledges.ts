/** @central How rock lies under water that hops down it. Real steps are uneven: a few high ones among many low ones, some ledges deep and some hardly there, because stone breaks where it is weak and lime builds its dams higher where the ground is steeper. `ledgesOf` draws them once for a fall, as how far out and how far down each ledge lies, and both the ground and the water ask here, so the water always lies on the rock it falls over. */
import type { Flat } from '../woodland/stream.ts';

export const LEDGES = { least: 0.3, tallest: 2.6, deepest: 1.9, rarer: 2.4 } as const;

export interface Ledge {
  readonly out: number;
  readonly down: number;
}

const L = LEDGES;

const drawn = (key: number): number => {
  const wave = Math.sin(key * 127.1 + 311.7) * 43758.5453;
  return wave - Math.floor(wave);
};

export const keyOf = ([x, z]: Flat): number => Math.round(x * 8) * 0.37 + Math.round(z * 8) * 0.73;

export function ledgesOf(drop: number, hop: number, key: number): readonly Ledge[] {
  const count = Math.max(1, Math.round(drop / hop));
  const sharesOf = (most: number, salt: number): readonly number[] => {
    const sizes = Array.from({ length: count }, (_, index) => L.least + most * drawn(key + index * 1.31 + salt) ** L.rarer);
    const whole = sizes.reduce((sum, size) => sum + size, 0);
    let sofar = 0;
    return sizes.map((size) => (sofar += size) / whole);
  };
  const [out, down] = [sharesOf(L.deepest, 0.5), sharesOf(L.tallest, 7.9)];
  return [{ out: 0, down: 0 }, ...out.map((share, index): Ledge => ({ out: share, down: down[index]! }))];
}
