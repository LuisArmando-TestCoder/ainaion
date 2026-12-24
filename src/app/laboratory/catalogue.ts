/** @central The molecules this ship has made. Each is kept by its fingerprint so it can be drawn, counted, poured back and named. Its shape comes later, from the chemist. */
import { formulaText, identityOf, type Known, type Molecule, type Place, type Record, type ScientificName } from '../../engine/matter/index.ts';

export interface Entry {
  readonly identity: string;
  readonly molecule: Molecule;
  readonly places: readonly Place[] | undefined;
  readonly known: Known | undefined;
  readonly name: ScientificName | undefined;
  readonly title: string;
}

export interface Catalogue {
  readonly learn: (molecule: Molecule, identity?: string, name?: ScientificName) => void;
  readonly entryOf: (identity: string) => Entry | undefined;
  readonly entries: () => readonly Entry[];
  readonly draw: (identity: string, study: { readonly places: readonly Place[]; readonly name: ScientificName }) => void;
}

const FIRST_LETTER_AFTER_PLACES = /^((?:tert-|[^a-z])*)(?<![A-Z])([a-z])/;
export const titled = (name: string): string => name.replace(FIRST_LETTER_AFTER_PLACES, (_, places: string, letter: string) => `${places}${letter.toUpperCase()}`);

export function createCatalogue(record: Record, start: readonly Molecule[] = []): Catalogue {
  const entries = new Map<string, Entry>();
  const titleOf = (molecule: Molecule, known: Known | undefined, name: ScientificName | undefined): string => titled(known?.name ?? name?.text ?? formulaText(molecule));
  const learn = (molecule: Molecule, identity = identityOf(molecule), name?: ScientificName): void => {
    if (entries.has(identity)) return;
    const known = record.find(identity);
    entries.set(identity, { identity, molecule, known, name, places: undefined, title: titleOf(molecule, known, name) });
  };
  start.forEach((molecule) => learn(molecule));
  return {
    learn,
    entryOf: (identity) => entries.get(identity),
    entries: () => [...entries.values()],
    draw: (identity, { places, name }) => {
      const entry = entries.get(identity);
      if (entry) entries.set(identity, { ...entry, places, name, title: titleOf(entry.molecule, entry.known, name) });
    },
  };
}
