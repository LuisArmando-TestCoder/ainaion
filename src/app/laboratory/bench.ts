/** @central What is being joined: the recipe, its rules, and what the chemist last saw there. Making a molecule moves atoms in the hold. It does no chemistry itself and knows nothing of the page. */
import { type Counts, type Hold, isElement, type Load, ROOM_CELSIUS } from '../../engine/matter/index.ts';
import type { Catalogue } from './catalogue.ts';
import type { Picture, Product } from './chemist.ts';
import type { Chemistry } from './chemistry.ts';

export const BENCH = { mostAtoms: 100, startPower: 6, mostPower: 33 } as const;

export interface Ingredient {
  readonly kind: string;
  readonly portions: number;
}

export interface Bench {
  readonly ingredients: () => readonly Ingredient[];
  readonly power: () => number;
  readonly staysWhole: () => boolean;
  readonly celsius: () => number;
  readonly atoms: () => readonly string[];
  readonly picture: () => Picture;
  readonly spending: () => Load;
  readonly canMake: () => boolean;
  readonly change: (kind: string, by: number) => boolean;
  readonly fill: (recipe: Counts) => void;
  readonly empty: () => void;
  readonly setPower: (power: number) => void;
  readonly setRules: (staysWhole: boolean, celsius: number) => void;
  readonly rearrange: () => void;
  readonly make: () => readonly Product[];
  readonly step: (frameSeconds: number) => void;
  readonly watch: (changed: () => void) => void;
}

const before = (order: number, atoms: readonly string[], last?: Picture): Picture => ({ order, molecule: last?.molecule ?? { atoms, bonds: [] }, places: last?.places ?? [], products: [], choices: { chosen: 0, count: 0 }, searching: 0, isWrittenDown: false, reading: undefined });

export function createBench(hold: Hold, catalogue: Catalogue, chemistry: Chemistry): Bench {
  const portions = new Map<string, number>();
  let atoms: readonly string[] = [];
  let power: number = BENCH.startPower;
  let staysWhole = true;
  let celsius: number = ROOM_CELSIUS;
  let picture = before(0, atoms);
  let changed = (): void => undefined;

  const atomsIn = (kind: string): readonly string[] => (isElement(kind) ? [kind] : (catalogue.entryOf(kind)?.molecule.atoms ?? []));
  const search = (): void => {
    picture = before(picture.order + 1, atoms, picture);
    chemistry.start({ number: picture.order, atoms, staysWhole, celsius });
    changed();
  };
  const refill = (): void => {
    atoms = [...portions].flatMap(([kind, count]) => Array.from({ length: count }, () => atomsIn(kind)).flat());
    search();
  };
  const spending = (): Load => Object.fromEntries([...portions].map(([kind, count]) => [kind, BigInt(count) * 10n ** BigInt(power)]));
  chemistry.watch((next) => {
    if (next.order !== picture.order) return;
    const isNews = next.reading?.isComplete !== picture.reading?.isComplete || next.isWrittenDown !== picture.isWrittenDown || next.choices.chosen !== picture.choices.chosen || next.choices.count !== picture.choices.count;
    picture = next;
    if (isNews) changed();
  });

  return {
    ingredients: () => [...portions].map(([kind, count]) => ({ kind, portions: count })),
    power: () => power,
    staysWhole: () => staysWhole,
    celsius: () => celsius,
    atoms: () => atoms,
    picture: () => picture,
    spending,
    canMake: () => picture.products.length > 0 && Object.entries(spending()).every(([kind, count]) => hold.countOf(kind) >= count),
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
      const { chosen, count } = picture.choices;
      if (count > 1) chemistry.choose((chosen + 1) % count);
    },
    make: () => {
      const { products } = picture;
      if (!products.length || !hold.spend(spending())) return [];
      for (const { molecule, identity, name } of products) if (molecule.atoms.length > 1) catalogue.learn(molecule, identity, name);
      hold.addAll(Object.fromEntries(products.map(({ identity, each }) => [identity, BigInt(each) * 10n ** BigInt(power)])));
      return products;
    },
    step: chemistry.tick,
    watch: (next) => {
      changed = next;
    },
  };
}
