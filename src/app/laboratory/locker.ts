/** @central Keeps the hold and the molecules made between visits, in this browser only. When the browser refuses, the laboratory still works and simply forgets. */
import { type Hold, type Load, type Molecule, readLoad, writeLoad } from '../../engine/matter/index.ts';
import type { Catalogue } from './catalogue.ts';

export interface Saved {
  readonly load: Load;
  readonly molecules: readonly Molecule[];
}

export interface Locker {
  readonly read: () => Saved | undefined;
  readonly write: (hold: Hold, catalogue: Catalogue) => void;
}

export function openLocker(name: string, store: () => Storage = () => localStorage): Locker {
  return {
    read: () => {
      try {
        const saved = JSON.parse(store().getItem(name) ?? 'null') as { load: string; molecules: Molecule[] } | null;
        return saved ? { load: readLoad(saved.load), molecules: saved.molecules } : undefined;
      } catch {
        return undefined;
      }
    },
    write: (hold, catalogue) => {
      try {
        store().setItem(name, JSON.stringify({ load: writeLoad(hold.contents()), molecules: catalogue.entries().map(({ molecule }) => molecule) }));
      } catch {
        return;
      }
    },
  };
}
