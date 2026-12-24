/** @central The atoms. Every element with its measured facts: mass, ionization energy, electron affinity, pull on electrons (Allen scale) and radii. A fact nobody has measured is taken from the lighter element above it and listed in `guessed`. */
import table from '../../../assets/matter/elements.json' with { type: 'json' };

export type Block = 's' | 'p' | 'd' | 'f';

export interface Element {
  readonly number: number;
  readonly symbol: string;
  readonly name: string;
  readonly mass: number;
  readonly group: number;
  readonly period: number;
  readonly block: Block;
  readonly shells: readonly number[];
  readonly ionization: number;
  readonly affinity: number;
  readonly pull: number;
  readonly radii: readonly number[];
  readonly charges: readonly number[];
  readonly melts: number | null;
  readonly boils: number | null;
  readonly crust: number;
  readonly guessed: readonly string[];
}

export const ELEMENTS = table as readonly Element[];
const BY_SYMBOL = new Map(ELEMENTS.map((element) => [element.symbol, element]));

export function elementOf(symbol: string): Element {
  const element = BY_SYMBOL.get(symbol);
  if (!element) throw new Error(`There is no element ${symbol}.`);
  return element;
}

export const isElement = (symbol: string): boolean => BY_SYMBOL.has(symbol);
