import { readFile, writeFile } from 'node:fs/promises';
import { BUILT_BY_LIFE } from '../../src/engine/matter/life.ts';
import { identityOf } from '../../src/engine/matter/identity.ts';
import { scientificName } from '../../src/engine/matter/naming/index.ts';
import type { Molecule } from '../../src/engine/matter/molecule.ts';

interface Named extends Molecule {
  readonly name: string;
  readonly cid: number;
  readonly facts: Readonly<Partial<Record<(typeof FACTS)[number], number>>>;
}

const FACTS = ['melts', 'boils', 'ignites', 'burnsFrom', 'warming'] as const;
const named = JSON.parse(await readFile(process.argv[2]!, 'utf8')) as Named[];
const byIdentity = new Map<string, string>();
const CATALOGUE_CODE = /^(einecs|ccris|brn|nsc|unii|dtxsid|surecn|agn-pc|ctk|stk|sbb|zinc0|ag-h|maybridge|aroclor|ac1\w)[-\s\w]*\d|^ac1[a-z\d]+$|\(\d*ci[,)]| \(\d+ci\)/i;
const nameOf = (entry: Named): string => (CATALOGUE_CODE.test(entry.name) ? scientificName(entry).text : entry.name);
const plainness = (name: string): number => name.length + (/[()\[\],]|\d/.test(name) ? 20 : 0);
const plainestFirst = named.sort((a, b) => plainness(a.name) - plainness(b.name));
for (const entry of [...BUILT_BY_LIFE.map((each): Named => ({ ...each, ...each.molecule })), ...plainestFirst]) {
  const identity = identityOf(entry);
  if (byIdentity.has(identity)) continue;
  const facts = FACTS.map((fact) => entry.facts[fact] ?? '').join('|').replace(/\|+$/, '');
  byIdentity.set(identity, [identity, nameOf(entry), entry.cid || '', facts].join('|').replace(/\|+$/, ''));
}
await writeFile('assets/matter/names.txt', [...byIdentity.values()].sort().join('\n'));
console.log(`${byIdentity.size} names`);
