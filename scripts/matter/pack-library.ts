import { readFile, writeFile } from 'node:fs/promises';
import { holdingOf } from '../../src/engine/matter/bonding.ts';
import { formulaText, identityOf } from '../../src/engine/matter/identity.ts';
import { moleculeFromLine } from '../../src/engine/matter/library.ts';
import { type Named, nameLine, plainestFirst } from './plain-names.ts';

type Exported = Pick<Named, 'name' | 'cid' | 'facts'> & { readonly line: string };
const NAMES = 'assets/matter/names.txt';
const { famous, others } = JSON.parse(await readFile(process.argv[2]!, 'utf8')) as Readonly<Record<'famous' | 'others', Exported[]>>;
const names = new Map((await readFile(NAMES, 'utf8')).split('\n').map((line) => [line.slice(0, line.indexOf('|')), line]));
const taken = new Set<string>();

function shelfOf(entries: readonly Exported[], isFamous: boolean): string {
  const shelf = new Map<string, string[]>();
  for (const entry of entries) {
    const molecule = moleculeFromLine(entry.line);
    const identity = identityOf(molecule);
    if (taken.has(identity)) continue;
    if (holdingOf(molecule).total <= 0) {
      if (isFamous) throw new Error(`${entry.name} breaks the rules of bonding.`);
      continue;
    }
    taken.add(identity);
    const formula = formulaText(molecule);
    shelf.set(formula, [...(shelf.get(formula) ?? []), entry.line]);
    if (isFamous || !names.has(identity)) names.set(identity, nameLine(identity, { ...entry, ...molecule }));
  }
  return [...shelf].map(([formula, lines]) => [formula, ...lines].join(' ')).join('\n');
}

const library = { famous: shelfOf(famous, true), others: shelfOf(plainestFirst(others), false) };
await writeFile('assets/matter/library.json', `${JSON.stringify(library)}\n`);
await writeFile(NAMES, [...names.values()].sort().join('\n'));
console.log(`${taken.size} molecules written down, ${names.size} names`);
