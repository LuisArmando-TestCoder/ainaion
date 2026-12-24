/** @central The colours of the laboratory: the dusk, sand and ember of the world outside, and one colour for each kind of atom. */
import { elementOf } from '../../engine/matter/index.ts';

export const INKS = { dusk: '#1b1e3c', deep: '#12142b', sand: '#f6cdb0', pale: '#fdeadd', ember: '#ff6240' } as const;
type Colour = readonly [number, number, number];

const OWN: Readonly<Record<string, string>> = { H: '#f7f1ea', C: '#3b3d55', N: '#5a78f0', O: '#f04a35', F: '#a8e08c', P: '#f59a3c', S: '#f4cf4a', Cl: '#6fcf7d', Br: '#a5452f', I: '#7f4bb0', Si: '#d3a98a', Fe: '#c26a4a', Cu: '#d98253', Au: '#f0b93a', Ag: '#d5dae2', Na: '#9c86e8', K: '#8a62d8', Ca: '#9ad6c0', Mg: '#7fc7a4', Li: '#c58be0', B: '#f2a7a0', Al: '#b9c0cf', Ti: '#aab3c6' };
const BY_BLOCK: Readonly<Record<string, string>> = { s: '#9f8fe4', p: '#dba58e', d: '#93a5c9', f: '#6db6b2' };
const NOBLE = '#9fd8f0';

export function paintOf(symbol: string): string {
  const element = elementOf(symbol);
  return OWN[symbol] ?? (element.group === 18 ? NOBLE : BY_BLOCK[element.block]!);
}

export function linear(hex: string): Colour {
  const part = (from: number): number => (parseInt(hex.slice(from, from + 2), 16) / 255) ** 2.2;
  return [part(1), part(3), part(5)];
}

export const isDark = (hex: string): boolean => {
  const [red, green, blue] = linear(hex);
  return 0.21 * red + 0.72 * green + 0.07 * blue < 0.3;
};
