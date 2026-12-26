/** @central The names people have given to molecules, with facts they measured. A name is found by fingerprint only after physics has made the molecule; it never decides what forms. */
import { chemicalName } from './naming/interlingua.ts';

export interface Known {
  readonly name: string;
  readonly compound: number | undefined;
  readonly melts: number | undefined;
  readonly boils: number | undefined;
  readonly ignites: number | undefined;
  readonly burnsFrom: number | undefined;
  readonly warming: number | undefined;
}

export interface Record {
  readonly size: number;
  readonly find: (identity: string) => Known | undefined;
}

const numberIn = (text: string | undefined): number | undefined => (text ? Number(text) : undefined);

export function createRecord(text: string): Record {
  const lines = new Map(text.split('\n').map((line) => [line.slice(0, line.indexOf('|')), line.slice(line.indexOf('|') + 1)]));
  return {
    size: lines.size,
    find: (identity) => {
      const line = lines.get(identity);
      if (line === undefined) return undefined;
      const [name, compound, melts, boils, ignites, burnsFrom, warming] = line.split('|');
      return { name: chemicalName(name!), compound: numberIn(compound), melts: numberIn(melts), boils: numberIn(boils), ignites: numberIn(ignites), burnsFrom: numberIn(burnsFrom), warming: numberIn(warming) };
    },
  };
}
