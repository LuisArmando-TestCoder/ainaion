/** @central The molecules this ship has made. Each is kept by its fingerprint so it can be drawn, counted, poured back and named. */
import { countAtoms, formulaText, identityOf, type Known, type Molecule, type Place, type Record, settledShape } from '../../engine/matter/index.ts';

export interface Entry {
  readonly identity: string;
  readonly molecule: Molecule;
  readonly places: readonly Place[];
  readonly known: Known | undefined;
  readonly title: string;
}

export interface Catalogue {
  readonly learn: (molecule: Molecule) => Entry;
  readonly entryOf: (identity: string) => Entry | undefined;
  readonly moleculeOf: (identity: string) => Molecule | undefined;
  readonly entries: () => readonly Entry[];
}

export const titled = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1);

export function createCatalogue(record: Record, start: readonly Molecule[] = []): Catalogue {
  const entries = new Map<string, Entry>();
  const learn = (molecule: Molecule): Entry => {
    const identity = identityOf(molecule);
    const existing = entries.get(identity);
    if (existing) return existing;
    const known = record.find(identity);
    const entry = { identity, molecule, known, places: settledShape(molecule, countAtoms(molecule.atoms).H ?? 1), title: known ? titled(known.name) : formulaText(molecule) };
    entries.set(identity, entry);
    return entry;
  };
  start.forEach(learn);
  return { learn, entryOf: (identity) => entries.get(identity), moleculeOf: (identity) => entries.get(identity)?.molecule, entries: () => [...entries.values()] };
}
