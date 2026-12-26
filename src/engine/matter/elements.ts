/** @central The atoms. Every element with its measured facts: mass, ionization energy, electron affinity, pull on electrons (Allen scale) and radii. `name` is what a person reads, in Interlingua; `english` is what the naming rules build on. A fact nobody has measured is taken from the lighter element above it and listed in `guessed`. */
import table from '../../../assets/matter/elements.json' with { type: 'json' };
import { ELEMENT_NAMES } from './naming/interlingua.ts';

export type Block = 's' | 'p' | 'd' | 'f';

export interface Element {
  readonly number: number;
  readonly symbol: string;
  readonly name: string;
  readonly english: string;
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
  readonly guessed: readonly string[];
}

const capital = (word: string): string => `${word[0]!.toUpperCase()}${word.slice(1)}`;
export const ELEMENTS: readonly Element[] = (table as readonly Omit<Element, 'english'>[]).map((element) => ({ ...element, name: capital(ELEMENT_NAMES[element.name.toLowerCase()] ?? element.name), english: element.name }));
const BY_SYMBOL = new Map(ELEMENTS.map((element) => [element.symbol, element]));

export function elementOf(symbol: string): Element {
  const element = BY_SYMBOL.get(symbol);
  if (!element) throw new Error(`There is no element ${symbol}.`);
  return element;
}

export const isElement = (symbol: string): boolean => BY_SYMBOL.has(symbol);
