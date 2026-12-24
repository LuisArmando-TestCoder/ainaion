/** @central The hold of the ship. It keeps any number of atoms of every element, and of any molecule by its fingerprint. The ship hands over what one broken asteroid gave with `take`; the laboratory takes what it uses with `spend`, which takes everything asked for or nothing. */
import { elementOf } from './elements.ts';

export type Load = Readonly<Record<string, bigint>>;

export interface Hold {
  readonly take: (atoms: Readonly<Record<string, number>>) => void;
  readonly add: (kind: string, count: bigint) => void;
  readonly addAll: (load: Load) => void;
  readonly spend: (load: Load) => boolean;
  readonly countOf: (kind: string) => bigint;
  readonly contents: () => Load;
  readonly watch: (changed: () => void) => () => void;
}

const wholeAtoms = (count: number): bigint => (Number.isFinite(count) && count > 0 ? BigInt(Math.floor(count)) : 0n);

export function createHold(start: Load = {}): Hold {
  const counts = new Map<string, bigint>(Object.entries(start));
  const watchers = new Set<() => void>();
  const tell = (): void => watchers.forEach((changed) => changed());
  const countOf = (kind: string): bigint => counts.get(kind) ?? 0n;
  const put = (kind: string, count: bigint): void => {
    if (count < 0n) throw new Error(`Cannot add ${count} of ${kind}; use spend.`);
    counts.set(kind, countOf(kind) + count);
  };
  return {
    countOf,
    contents: () => Object.fromEntries([...counts].filter(([, count]) => count > 0n)),
    take: (atoms) => {
      for (const [symbol, count] of Object.entries(atoms)) put(elementOf(symbol).symbol, wholeAtoms(count));
      tell();
    },
    add: (kind, count) => {
      put(kind, count);
      tell();
    },
    addAll: (load) => {
      for (const [kind, count] of Object.entries(load)) put(kind, count);
      tell();
    },
    spend: (load) => {
      const asked = Object.entries(load);
      if (asked.some(([kind, count]) => count < 0n || countOf(kind) < count)) return false;
      for (const [kind, count] of asked) counts.set(kind, countOf(kind) - count);
      tell();
      return true;
    },
    watch: (changed) => {
      watchers.add(changed);
      return () => watchers.delete(changed);
    },
  };
}

export const writeLoad = (load: Load): string => JSON.stringify(Object.fromEntries(Object.entries(load).map(([kind, count]) => [kind, count.toString()])));

export function readLoad(text: string): Load {
  const saved: unknown = JSON.parse(text);
  if (typeof saved !== 'object' || saved === null) return {};
  return Object.fromEntries(Object.entries(saved).flatMap(([kind, count]) => (typeof count === 'string' && /^\d+$/.test(count) ? [[kind, BigInt(count)]] : [])));
}
