/** @central What is happening in the jar. Holds the recipe, searches for the molecule a little every step, lets its shape settle, then works out what it would become alone and in fire. It knows nothing of the page. */
import {
  type Arrangement,
  type Assembly,
  copiesToSettle,
  type Counts,
  createAssembly,
  createShape,
  dipoleOf,
  fireOf,
  FLAME_CELSIUS,
  heatOfFire,
  heatOfSettling,
  type Heats,
  type Hold,
  identityOf,
  isElement,
  type Load,
  type Molecule,
  type Place,
  ROOM_CELSIUS,
  settleFreely,
  type Shape,
  splitMolecules,
  type Trait,
  traitsOf,
} from '../../engine/matter/index.ts';
import type { Catalogue } from './catalogue.ts';

export const BENCH = { mostAtoms: 36, searchSteps: 260, readingSteps: 420, shakeWarmth: 0.3, coolingSteps: 110, stillness: 0.0008, largestFire: 48, startPower: 6, mostPower: 33 } as const;

export interface Ingredient {
  readonly kind: string;
  readonly portions: number;
}

export interface Product {
  readonly molecule: Molecule;
  readonly identity: string;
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

export interface Bench {
  readonly ingredients: () => readonly Ingredient[];
  readonly power: () => number;
  readonly staysWhole: () => boolean;
  readonly celsius: () => number;
  readonly atoms: () => readonly string[];
  readonly molecule: () => Molecule;
  readonly places: () => readonly Place[];
  readonly products: () => readonly Product[];
  readonly choices: () => { readonly chosen: number; readonly count: number };
  readonly searching: () => number;
  readonly reading: () => Reading | undefined;
  readonly spending: () => Load;
  readonly canMake: () => boolean;
  readonly change: (kind: string, by: number) => boolean;
  readonly fill: (recipe: Counts) => void;
  readonly empty: () => void;
  readonly setPower: (power: number) => void;
  readonly setRules: (staysWhole: boolean, celsius: number) => void;
  readonly rearrange: () => void;
  readonly make: () => readonly Product[];
  readonly step: () => void;
  readonly watch: (changed: () => void) => void;
}

const NOTHING: Molecule = { atoms: [], bonds: [] };

export function productsOf(molecule: Molecule): readonly Product[] {
  const found = new Map<string, Product>();
  for (const part of splitMolecules(molecule)) {
    const identity = part.atoms.length === 1 ? part.atoms[0]! : identityOf(part);
    found.set(identity, { molecule: part, identity, each: (found.get(identity)?.each ?? 0) + 1 });
  }
  return [...found.values()].sort((a, b) => b.molecule.atoms.length - a.molecule.atoms.length);
}

export function createBench(hold: Hold, catalogue: Catalogue): Bench {
  const portions = new Map<string, number>();
  let atoms: string[] = [];
  let power: number = BENCH.startPower;
  let staysWhole = true;
  let celsius: number = ROOM_CELSIUS;
  let assembly: Assembly | undefined;
  let shape: Shape = createShape(NOTHING);
  let molecule = NOTHING;
  let found: readonly Arrangement[] = [];
  let chosen = 0;
  let cooling = 0;
  let isStill = true;
  let reading: Reading | undefined;
  let alone: Assembly | undefined;
  let fire: Assembly | undefined;
  let changed = (): void => undefined;

  const atomsIn = (kind: string): readonly string[] => (isElement(kind) ? [kind] : (catalogue.moleculeOf(kind)?.atoms ?? []));
  const place = (next: readonly string[]): void => {
    const waiting = atoms.map((symbol, atom) => ({ symbol, place: shape.places[atom] }));
    const from = next.map((symbol) => {
      const index = waiting.findIndex((each) => each.symbol === symbol);
      return index < 0 ? undefined : waiting.splice(index, 1)[0]!.place;
    });
    atoms = [...next];
    molecule = { atoms, bonds: [] };
    shape = createShape(molecule, atoms.length + 1, from);
  };
  const search = (): void => {
    assembly = atoms.length ? createAssembly(atoms, { staysWhole, celsius, seed: atoms.length }) : undefined;
    found = [];
    chosen = 0;
    reading = undefined;
    alone = undefined;
    fire = undefined;
    isStill = false;
    changed();
  };
  const refill = (): void => {
    place([...portions].flatMap(([kind, count]) => Array.from({ length: count }, () => atomsIn(kind)).flat()));
    search();
  };
  const choose = (index: number): void => {
    chosen = index;
    molecule = found[index]!.molecule;
    shape.rebond(molecule);
    cooling = BENCH.coolingSteps;
    isStill = false;
    reading = undefined;
    alone = undefined;
    fire = undefined;
    changed();
  };
  const run = (work: Assembly): Arrangement | undefined => {
    work.advance(BENCH.readingSteps);
    return work.isDone() ? work.found()[0] : undefined;
  };
  const read = (heats: Heats, settled: readonly Product[], burnt: readonly Product[], isComplete: boolean): void => {
    reading = { holds: found[chosen]!.holds, dipole: dipoleOf(molecule, shape.places), traits: traitsOf(molecule, shape.places, heats), heats, settled, burnt, isComplete };
    changed();
  };
  const readFurther = (): void => {
    const known = reading;
    if (!known || known.isComplete) return;
    if (productsOf(molecule).length > 1 || productsOf(molecule)[0]?.each !== 1) return read(known.heats, known.settled, known.burnt, true);
    if (known.heats.settling === undefined) {
      alone ??= settleFreely(Array.from({ length: copiesToSettle(molecule) }, () => molecule.atoms).flat());
      const settled = run(alone);
      if (settled) read({ settling: Math.max(0, heatOfSettling(molecule, settled)) }, productsOf(settled.molecule), [], false);
      return;
    }
    const flame = fireOf(molecule);
    if (!flame || flame.atoms.length > BENCH.largestFire) return read(known.heats, known.settled, [], true);
    fire ??= settleFreely(flame.atoms, FLAME_CELSIUS);
    const burnt = run(fire);
    if (burnt) read({ ...known.heats, burning: Math.max(0, heatOfFire(molecule, flame, burnt)) }, known.settled, productsOf(burnt.molecule), true);
  };
  const spending = (): Load => Object.fromEntries([...portions].map(([kind, count]) => [kind, BigInt(count) * 10n ** BigInt(power)]));

  return {
    ingredients: () => [...portions].map(([kind, count]) => ({ kind, portions: count })),
    power: () => power,
    staysWhole: () => staysWhole,
    celsius: () => celsius,
    atoms: () => atoms,
    molecule: () => molecule,
    places: () => shape.places,
    products: () => (found.length ? productsOf(molecule) : []),
    choices: () => ({ chosen, count: found.length }),
    searching: () => (assembly && !found.length ? assembly.progress() : 1),
    reading: () => reading,
    spending,
    canMake: () => found.length > 0 && Object.entries(spending()).every(([kind, count]) => hold.countOf(kind) >= count),
    change: (kind, by) => {
      const next = (portions.get(kind) ?? 0) + by;
      if (next < 0 || atoms.length + by * atomsIn(kind).length > BENCH.mostAtoms) return false;
      if (next === 0) portions.delete(kind);
      else portions.set(kind, next);
      refill();
      return true;
    },
    fill: (recipe) => {
      portions.clear();
      for (const [kind, count] of Object.entries(recipe)) portions.set(kind, count);
      refill();
    },
    empty: () => {
      portions.clear();
      refill();
    },
    setPower: (next) => {
      power = Math.max(0, Math.min(BENCH.mostPower, next));
      changed();
    },
    setRules: (whole, degrees) => {
      staysWhole = whole;
      celsius = degrees;
      search();
    },
    rearrange: () => {
      if (found.length > 1) choose((chosen + 1) % found.length);
    },
    make: () => {
      if (!found.length || !hold.spend(spending())) return [];
      const made = productsOf(molecule);
      for (const product of made) if (product.molecule.atoms.length > 1) catalogue.learn(product.molecule);
      hold.addAll(Object.fromEntries(made.map(({ identity, each }) => [identity, BigInt(each) * 10n ** BigInt(power)])));
      return made;
    },
    step: () => {
      if (assembly && !found.length) {
        assembly.advance(BENCH.searchSteps);
        if (assembly.isDone()) {
          found = assembly.found();
          choose(0);
        } else {
          shape.rebond(assembly.current());
          molecule = assembly.current();
        }
        shape.step(BENCH.shakeWarmth);
        return;
      }
      if (!isStill) {
        cooling = Math.max(0, cooling - 1);
        const moved = shape.step((BENCH.shakeWarmth * cooling) / BENCH.coolingSteps);
        if (cooling === 0 && moved < BENCH.stillness && found.length) {
          isStill = true;
          read({}, [], [], false);
        }
        return;
      }
      readFurther();
    },
    watch: (next) => {
      changed = next;
    },
  };
}

