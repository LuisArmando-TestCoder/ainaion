import { scientificName } from '../../src/engine/matter/naming/index.ts';
import type { Molecule } from '../../src/engine/matter/molecule.ts';

export interface Named extends Molecule {
  readonly name: string;
  readonly cid: number;
  readonly facts: Readonly<Partial<Record<(typeof FACTS)[number], number>>>;
}

const FACTS = ['melts', 'boils', 'ignites', 'burnsFrom', 'warming'] as const;
const CATALOGUE_CODE = /^(einecs|ccris|brn|nsc|unii|dtxsid|surecn|agn-pc|ctk|stk|sbb|zinc0|ag-h|maybridge|aroclor|ac1\w)[-\s\w]*\d|^ac1[a-z\d]+$|\(\d*ci[,)]| \(\d+ci\)/i;

export const plainName = (entry: Named): string => (CATALOGUE_CODE.test(entry.name) ? scientificName(entry).text : entry.name);
const plainness = (name: string): number => name.length + (/[()\[\],]|\d/.test(name) ? 20 : 0);
export const plainestFirst = <Each extends { readonly name: string }>(entries: readonly Each[]): readonly Each[] => [...entries].sort((a, b) => plainness(a.name) - plainness(b.name));

export function nameLine(identity: string, entry: Named): string {
  const facts = FACTS.map((fact) => entry.facts[fact] ?? '').join('|');
  return [identity, plainName(entry), entry.cid || '', facts].join('|').replace(/\|+$/, '');
}
