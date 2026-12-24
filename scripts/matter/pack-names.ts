import { readFile, writeFile } from 'node:fs/promises';
import { identityOf } from '../../src/engine/matter/identity.ts';
import type { Molecule } from '../../src/engine/matter/molecule.ts';

interface Named extends Molecule {
  readonly name: string;
  readonly cid: number;
  readonly facts: Readonly<Record<string, number>>;
}

const FACTS = ['melts', 'boils', 'ignites', 'burnsFrom', 'warming'] as const;
const named = JSON.parse(await readFile(process.argv[2]!, 'utf8')) as Named[];
const byIdentity = new Map<string, string>();
const plainness = (name: string): number => name.length + (/[()\[\],]|\d/.test(name) ? 20 : 0);
for (const entry of named.sort((a, b) => plainness(a.name) - plainness(b.name))) {
  const identity = identityOf(entry);
  if (byIdentity.has(identity)) continue;
  const facts = FACTS.map((fact) => entry.facts[fact] ?? '').join('|').replace(/\|+$/, '');
  byIdentity.set(identity, [identity, entry.name, entry.cid || '', facts].join('|').replace(/\|+$/, ''));
}
await writeFile('assets/matter/names.txt', [...byIdentity.values()].sort().join('\n'));
console.log(`${byIdentity.size} names`);
