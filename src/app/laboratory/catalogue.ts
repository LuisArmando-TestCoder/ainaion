/** @central The molecules this ship has made. Each is kept by its fingerprint so it can be drawn, counted, poured back and named. Its shape comes later, from the chemist. */
import { formulaText, identityOf, type Known, type Molecule, type Place, type Record } from '../../engine/matter/index.ts';

export interface Entry {
  readonly identity: string;
  readonly molecule: Molecule;
  readonly places: readonly Place[] | undefined;
  readonly known: Known | undefined;
  readonly title: string;
}

export interface Catalogue {
  readonly learn: (molecule: Molecule, identity?: string) => void;
  readonly entryOf: (identity: string) => Entry | undefined;
  readonly entries: () => readonly Entry[];
  readonly draw: (identity: string, places: readonly Place[]) => void;
}

export const titled = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1);

export function createCatalogue(record: Record, start: readonly Molecule[] = []): Catalogue {
  const entries = new Map<string, Entry>();
  const learn = (molecule: Molecule, identity = identityOf(molecule)): void => {
    if (entries.has(identity)) return;
    const known = record.find(identity);
    entries.set(identity, { identity, molecule, known, places: undefined, title: known ? titled(known.name) : formulaText(molecule) });
  };
  start.forEach((molecule) => learn(molecule));
  return {
    learn,
    entryOf: (identity) => entries.get(identity),
    entries: () => [...entries.values()],
    draw: (identity, places) => {
      const entry = entries.get(identity);
      if (entry) entries.set(identity, { ...entry, places });
    },
  };
}
