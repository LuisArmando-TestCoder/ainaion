/** @central How a molecule is found. Atoms are shaken while hot and cooled slowly; bonds break, swap and form, and what survives the cooling is an arrangement that holds together well. Atoms left free part more readily the hotter they are, because apart they have more ways to move. Nothing is looked up. */
import { createRng, type Rng } from '../rng/rng.ts';
import { holdingOf } from './bonding.ts';
import { elementOf } from './elements.ts';
import { identityOf } from './identity.ts';
import { type Bond, type Molecule } from './molecule.ts';
import { mostPairs, restingPairs } from './valence.ts';

export const ASSEMBLY = { hottest: 420, coldest: 6, stepsPerAtom: 520, fewestSteps: 1500, partingCost: 900, attempts: 7, fewestAttempts: 2, crowd: 48, mostKept: 8 } as const;

export const ROOM_CELSIUS = 25;
const FREEDOM_PER_KELVIN = 0.13;
const ZERO_CELSIUS = 273.15;
export const freedomAt = (celsius: number): number => FREEDOM_PER_KELVIN * (celsius + ZERO_CELSIUS);

export interface AssemblyRules {
  readonly staysWhole: boolean;
  readonly celsius?: number;
  readonly seed?: number;
}

export interface Arrangement {
  readonly molecule: Molecule;
  readonly identity: string;
  readonly holds: number;
  readonly parts: number;
}

export interface Assembly {
  readonly advance: (steps: number) => void;
  readonly progress: () => number;
  readonly isDone: () => boolean;
  readonly current: () => Molecule;
  readonly found: () => readonly Arrangement[];
}

type Pairs = Uint8Array;

export function createAssembly(atoms: readonly string[], { staysWhole, celsius = ROOM_CELSIUS, seed = 1 }: AssemblyRules): Assembly {
  const size = atoms.length;
  const elements = atoms.map(elementOf);
  const most = elements.map(mostPairs);
  const resting = elements.map(restingPairs);
  const active = atoms.flatMap((_, atom) => (most[atom]! > 0 ? [atom] : []));
  const steps = Math.max(ASSEMBLY.fewestSteps, ASSEMBLY.stepsPerAtom * size);
  const attempts = Math.max(ASSEMBLY.fewestAttempts, Math.round(ASSEMBLY.attempts * Math.min(1, ASSEMBLY.crowd / size) ** 2));
  const kept = new Map<string, Arrangement>();
  let random: Rng = createRng(seed);
  let attempt = 0;
  let step = 0;
  let pairs: Pairs = new Uint8Array(size * size);
  let used = new Uint8Array(size);
  let worth = 0;

  const read = (): Molecule => {
    const bonds: Bond[] = [];
    for (let from = 0; from < size; from++) for (let to = from + 1; to < size; to++) if (pairs[from * size + to]) bonds.push([from, to, pairs[from * size + to]!]);
    return { atoms, bonds };
  };
  const joinedTo = new Int32Array(size);
  const partsOf = ({ bonds }: Molecule): number => {
    joinedTo.fill(-1);
    const rootOf = (atom: number): number => {
      let root = atom;
      while (joinedTo[root]! >= 0) root = joinedTo[root]!;
      return root;
    };
    let parts = size;
    for (const [from, to] of bonds) {
      const [a, b] = [rootOf(from), rootOf(to)];
      if (a === b) continue;
      joinedTo[b] = a;
      parts--;
    }
    return parts;
  };
  const partWorth = staysWhole ? -ASSEMBLY.partingCost : freedomAt(celsius);
  const worthOf = (molecule: Molecule): number => holdingOf(molecule).total + partWorth * (partsOf(molecule) - 1);
  const change = (from: number, to: number, by: number): boolean => {
    const next = pairs[from * size + to]! + by;
    if (from === to || next < 0 || next > 3 || used[from]! + by > most[from]! || used[to]! + by > most[to]!) return false;
    pairs[from * size + to] = next;
    pairs[to * size + from] = next;
    used[from]! += by;
    used[to]! += by;
    return true;
  };
  const anyAtom = (): number => active[Math.floor(random() * active.length)]!;
  const anyPartner = (atom: number): number => {
    let chosen = -1;
    let seen = 0;
    for (let other = 0; other < size; other++) if (pairs[atom * size + other] && random() * ++seen < 1) chosen = other;
    return chosen;
  };

  const settleFreely = (): void => {
    for (const from of [...active].sort((a, b) => resting[b]! - resting[a]! || random() - 0.5)) {
      const partners = active.filter((to) => to !== from && used[to]! < resting[to]!).sort(() => random() - 0.5);
      for (const to of partners) if (used[from]! < resting[from]!) change(from, to, 1);
    }
  };
  const begin = (): void => {
    pairs = new Uint8Array(size * size);
    used = new Uint8Array(size);
    random = createRng(seed * 7919 + attempt);
    settleFreely();
    worth = worthOf(read());
    step = 0;
  };
  const passAlong = (atom: number, giver: number): boolean => {
    const middle = anyPartner(giver);
    const taker = middle < 0 ? -1 : anyPartner(middle);
    if (taker < 0 || new Set([atom, giver, middle, taker]).size < 4) return false;
    return change(atom, giver, -1) && change(middle, taker, -1) && change(atom, taker, 1) && change(giver, middle, 1);
  };
  const join = (atom: number, giver: number, middle: number): boolean => {
    const taker = anyPartner(middle);
    if (taker < 0 || new Set([atom, giver, middle, taker]).size < 4) return false;
    return change(atom, giver, -1) && change(middle, taker, -1) && change(atom, taker, 1) && change(giver, middle, 1);
  };
  const tryMove = (): boolean => {
    const kind = random();
    const a = anyAtom();
    const b = anyPartner(a);
    if (kind < 0.25) return change(a, anyAtom(), 1);
    if (b < 0) return false;
    if (kind < 0.32) return change(a, b, -1);
    if (kind < 0.42) return passAlong(a, b);
    const c = anyAtom();
    if (kind < 0.47) return join(a, b, c);
    if (kind < 0.6) return change(a, b, -1) && change(a, c, 1);
    const d = anyPartner(c);
    if (d < 0 || c === a || c === b || d === a || d === b) return false;
    return change(a, b, -1) && change(c, d, -1) && change(a, c, 1) && change(b, d, 1);
  };
  const keep = (): void => {
    const molecule = read();
    const identity = identityOf(molecule);
    const holds = holdingOf(molecule).total;
    if ((kept.get(identity)?.holds ?? -Infinity) < holds) kept.set(identity, { molecule, identity, holds, parts: partsOf(molecule) });
  };
  const isDone = (): boolean => attempt >= attempts || active.length < 2;

  begin();
  if (isDone()) keep();
  return {
    isDone,
    current: read,
    progress: () => (isDone() ? 1 : (attempt + step / steps) / attempts),
    found: () => [...kept.values()].sort((a, b) => (staysWhole ? a.parts - b.parts : 0) || b.holds + partWorth * b.parts - (a.holds + partWorth * a.parts)).slice(0, ASSEMBLY.mostKept),
    advance: (count) => {
      for (let i = 0; i < count && !isDone(); i++) {
        const heat = ASSEMBLY.hottest * (ASSEMBLY.coldest / ASSEMBLY.hottest) ** (step / steps);
        const before = pairs.slice();
        const usedBefore = used.slice();
        const next = tryMove() ? worthOf(read()) : -Infinity;
        if (next >= worth || random() < Math.exp((next - worth) / heat)) worth = next;
        else {
          pairs = before;
          used = usedBefore;
        }
        if (++step < steps) continue;
        keep();
        attempt++;
        if (!isDone()) begin();
      }
    },
  };
}

export function assemble(atoms: readonly string[], rules: AssemblyRules): readonly Arrangement[] {
  const assembly = createAssembly(atoms, rules);
  while (!assembly.isDone()) assembly.advance(1000);
  return assembly.found();
}
