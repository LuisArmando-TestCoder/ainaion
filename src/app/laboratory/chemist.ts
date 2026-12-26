/** @central Everything in the laboratory that takes long: finding the molecule, letting its shape settle, working out what it falls into alone and in fire, and settling the shape of a molecule asked about. It also works out the name of every molecule it finds. It answers one tick at a time and stops when the time it was given is spent. It runs in its own thread and knows nothing of the page. */
import { elapsedMilliseconds } from '../../engine/clock/index.ts';
import {
  type Arrangement,
  assemble,
  type Assembly,
  chemicalName,
  copiesToSettle,
  createAssembly,
  createShape,
  dipoleOf,
  fireOf,
  FLAME_CELSIUS,
  heatOfFire,
  heatOfSettling,
  type Heats,
  identityOf,
  type Molecule,
  type Place,
  rankedTogether,
  type ScientificName,
  scientificName,
  settledShape,
  settleFreely,
  type Shape,
  splitMolecules,
  type Trait,
  traitsOf,
  worstStretch,
  type Written,
  writtenFor,
} from '../../engine/matter/index.ts';

export const CHEMIST = { searchSteps: 60, shakeWarmth: 0.3, coolingSteps: 110, coolingStepsPerTick: 2, settlingStepsPerTick: 10, stillness: 0.0008, mostSettlingSteps: 1500, tangled: 0.06, mostShakes: 5, harderEachShake: 0.35, largestFire: 48 } as const;

const nameOf = (molecule: Molecule): ScientificName => {
  const { text, from } = scientificName(molecule);
  return { text: chemicalName(text), from };
};

export interface Product {
  readonly molecule: Molecule;
  readonly identity: string;
  readonly name: ScientificName;
  readonly each: number;
}

export interface Reading {
  readonly holds: number;
  readonly dipole: number;
  readonly traits: readonly Trait[];
  readonly heats: Heats;
  readonly settled: readonly Product[];
  readonly burnt: readonly Product[];
  readonly isComplete: boolean;
}

export interface Order {
  readonly number: number;
  readonly atoms: readonly string[];
  readonly staysWhole: boolean;
  readonly celsius: number;
}

export interface Picture {
  readonly order: number;
  readonly molecule: Molecule;
  readonly places: readonly Place[];
  readonly products: readonly Product[];
  readonly choices: { readonly chosen: number; readonly count: number };
  readonly searching: number;
  readonly isWrittenDown: boolean;
  readonly reading: Reading | undefined;
}

export interface Study {
  readonly molecule: Molecule;
  readonly identity: string;
  readonly name: ScientificName;
  readonly places: readonly Place[];
}

export type Ask =
  | { readonly kind: 'start'; readonly order: Order }
  | { readonly kind: 'choose'; readonly index: number }
  | { readonly kind: 'tick'; readonly milliseconds: number }
  | { readonly kind: 'study'; readonly number: number; readonly molecule: Molecule }
  | { readonly kind: 'join'; readonly number: number; readonly atoms: readonly string[] };
export type Answer = { readonly kind: 'picture'; readonly picture: Picture } | { readonly kind: 'study'; readonly number: number; readonly study: Study };

export interface Chemist {
  readonly hear: (ask: Ask) => Answer | undefined;
}

const NOTHING: Molecule = { atoms: [], bonds: [] };
const NONE_WRITTEN: Written = { famous: [], others: [] };

export function productsOf(molecule: Molecule): readonly Product[] {
  const found = new Map<string, Product>();
  for (const part of splitMolecules(molecule)) {
    const identity = part.atoms.length === 1 ? part.atoms[0]! : identityOf(part);
    const before = found.get(identity);
    found.set(identity, before ? { ...before, each: before.each + 1 } : { molecule: part, identity, name: nameOf(part), each: 1 });
  }
  return [...found.values()].sort((a, b) => b.molecule.atoms.length - a.molecule.atoms.length);
}

const study = (molecule: Molecule): Study => ({ molecule, identity: identityOf(molecule), name: nameOf(molecule), places: settledShape(molecule) });

export function createChemist(): Chemist {
  let order: Order = { number: 0, atoms: [], staysWhole: true, celsius: 0 };
  let assembly: Assembly | undefined;
  let shape: Shape = createShape(NOTHING);
  let molecule = NOTHING;
  let products: readonly Product[] = [];
  let written = NONE_WRITTEN;
  let found: readonly Arrangement[] = [];
  let chosen = 0;
  let cooling = 0;
  let settling = 0;
  let shakes = 0;
  let isStill = true;
  let reading: Reading | undefined;
  let alone: Assembly | undefined;
  let fire: Assembly | undefined;

  const forgetReading = (): void => {
    reading = undefined;
    alone = undefined;
    fire = undefined;
    isStill = false;
  };
  const start = (next: Order): void => {
    const waiting = molecule.atoms.map((symbol, atom) => ({ symbol, place: shape.places[atom] }));
    const from = next.atoms.map((symbol) => {
      const index = waiting.findIndex((each) => each.symbol === symbol);
      return index < 0 ? undefined : waiting.splice(index, 1)[0]!.place;
    });
    order = next;
    molecule = { atoms: next.atoms, bonds: [] };
    products = [];
    shape = createShape(molecule, next.atoms.length + 1, from);
    assembly = next.atoms.length ? createAssembly(next.atoms, { staysWhole: next.staysWhole, celsius: next.celsius, seed: next.atoms.length }) : undefined;
    written = next.staysWhole ? writtenFor(next.atoms) : NONE_WRITTEN;
    found = written.famous;
    chosen = 0;
    forgetReading();
    isStill = !assembly;
    choose(0);
  };
  const shake = (): void => {
    shakes++;
    cooling = CHEMIST.coolingSteps;
    settling = 0;
  };
  const choose = (index: number): void => {
    if (!found[index]) return;
    chosen = index;
    molecule = found[index].molecule;
    products = productsOf(molecule);
    shape.rebond(molecule);
    shakes = 0;
    shake();
    forgetReading();
  };
  const run = (work: Assembly): Arrangement | undefined => {
    work.advance(CHEMIST.searchSteps);
    return work.isDone() ? work.found()[0] : undefined;
  };
  const read = (heats: Heats, settled: readonly Product[], burnt: readonly Product[], isComplete: boolean): void => {
    reading = { holds: found[chosen]!.holds, dipole: dipoleOf(molecule, shape.places), traits: traitsOf(molecule, shape.places, heats), heats, settled, burnt, isComplete };
  };
  const readFurther = (known: Reading): void => {
    if (products.length > 1 || products[0]?.each !== 1) return read(known.heats, known.settled, known.burnt, true);
    if (known.heats.settling === undefined) {
      alone ??= settleFreely(Array.from({ length: copiesToSettle(molecule) }, () => molecule.atoms).flat());
      const settled = run(alone);
      if (settled) read({ settling: Math.max(0, heatOfSettling(molecule, settled)) }, productsOf(settled.molecule), [], false);
      return;
    }
    const flame = fireOf(molecule);
    if (!flame || flame.atoms.length > CHEMIST.largestFire) return read(known.heats, known.settled, [], true);
    fire ??= settleFreely(flame.atoms, FLAME_CELSIUS);
    const burnt = run(fire);
    if (burnt) read({ ...known.heats, burning: Math.max(0, heatOfFire(molecule, flame, burnt)) }, known.settled, productsOf(burnt.molecule), true);
  };
  const isSearching = (): boolean => assembly !== undefined && !assembly.isDone();
  const isWrittenDown = (): boolean => found.length > 0 && !isSearching() && !assembly!.found().some(({ identity }) => identity === found[chosen]!.identity);
  const settle = (): void => {
    cooling = Math.max(0, cooling - 1);
    const warmth = CHEMIST.shakeWarmth * (1 + CHEMIST.harderEachShake * (shakes - 1));
    const moved = shape.step((warmth * cooling) / CHEMIST.coolingSteps);
    if (cooling > 0 || (moved >= CHEMIST.stillness && ++settling < CHEMIST.mostSettlingSteps)) return;
    if (shakes < CHEMIST.mostShakes && worstStretch(molecule, shape.places) > CHEMIST.tangled) return shake();
    isStill = true;
    read({}, [], [], false);
  };
  const search = (): void => {
    assembly!.advance(CHEMIST.searchSteps);
    if (!assembly!.isDone()) return;
    const isShown = found.length > 0;
    found = rankedTogether(written, assembly!.found());
    if (!isShown) choose(0);
  };
  const spend = (milliseconds: number, work: () => boolean): void => {
    let spent = 0;
    let isUnfinished = true;
    while (isUnfinished && spent < milliseconds) spent += elapsedMilliseconds(() => (isUnfinished = work()));
  };
  const searchFor = (milliseconds: number): void =>
    spend(milliseconds, () => {
      search();
      return isSearching();
    });
  const tick = (milliseconds: number): void => {
    if (!found.length && assembly) {
      searchFor(milliseconds);
      if (found.length) return;
      molecule = assembly.current();
      shape.rebond(molecule);
      shape.step(CHEMIST.shakeWarmth);
      return;
    }
    if (!isStill) {
      const steps = cooling > 0 ? CHEMIST.coolingStepsPerTick : CHEMIST.settlingStepsPerTick;
      for (let step = 0; step < steps && !isStill; step++) settle();
      return;
    }
    if (isSearching()) return searchFor(milliseconds);
    spend(milliseconds, () => {
      if (reading && !reading.isComplete) readFurther(reading);
      return reading !== undefined && !reading.isComplete;
    });
  };
  const picture = (): Answer => ({
    kind: 'picture',
    picture: { order: order.number, molecule, places: shape.places, products, choices: { chosen, count: found.length }, searching: isSearching() ? assembly!.progress() : 1, isWrittenDown: isWrittenDown(), reading },
  });

  return {
    hear: (ask) => {
      if (ask.kind === 'study') return { kind: 'study', number: ask.number, study: study(ask.molecule) };
      if (ask.kind === 'join') return { kind: 'study', number: ask.number, study: study(assemble(ask.atoms, { staysWhole: true })[0]!.molecule) };
      if (ask.kind === 'start') start(ask.order);
      if (ask.kind === 'choose') choose(ask.index);
      if (ask.kind === 'tick') tick(ask.milliseconds);
      return picture();
    },
  };
}
