/** @central Fills what accepts. Given an `Accepting` and a list of things that could go there, it spreads as many places over the patch as it takes, throws dice for what comes to each, and lets the patch snap it there beside the others. `kinds` says whether they are all alike, each another one, or as the dice fall. `beside` is what already stands there and is not stood in, without being counted, and `strays` how far a place may lie off the even spread, where nought puts a single thing exactly in the middle. The dice come from outside, so one place always fills itself the same way and another place another way. */
import { type Accepted, type Accepting, refusalOf, type Spot } from './accepting.ts';
import { type Flat, overPatch, snapped, type Taken } from './snapping.ts';

export const FILLING = { strays: 0.12 } as const;

export interface Stood<Thing extends Accepted> extends Taken {
  readonly thing: Thing;
}

export interface Filling {
  readonly dice: () => number;
  readonly kinds?: 'alike' | 'each another' | 'any';
  readonly turnAt?: (spot: Spot) => number;
  readonly beside?: readonly Taken[];
  readonly strays?: number;
}

function spreadOver({ where: { deep, half }, limits: { most } }: Accepting, dice: () => number, strays: number): readonly Flat[] {
  const rows = Math.max(1, Math.min(most, Math.round(Math.sqrt((most * deep) / half))));
  const beside = Math.ceil(most / rows);
  const placed = (nth: number, count: number, reach: number): number => ((2 * (nth + 0.5 + (dice() - 0.5) * strays)) / count - 1) * reach;
  return Array.from({ length: most }, (_, nth): Flat => [placed(Math.floor(nth / beside), rows, deep), placed(nth % beside, beside, half)]);
}

const shuffled = <Thing>(things: readonly Thing[], dice: () => number): readonly Thing[] => things.map((thing) => ({ thing, drawn: dice() })).sort((one, other) => one.drawn - other.drawn).map(({ thing }) => thing);

export function filled<Thing extends Accepted>(accepting: Accepting, offers: readonly Thing[], { dice, kinds = 'any', turnAt = () => accepting.where.turn, beside = [], strays = FILLING.strays }: Filling): readonly Stood<Thing>[] {
  const stood: Stood<Thing>[] = [];
  const isWanted = (thing: Thing): boolean => {
    if (kinds === 'alike') return stood.length === 0 || stood[0]!.thing === thing;
    return kinds === 'any' || stood.every((other) => other.thing !== thing);
  };
  const standing = (thing: Thing, wished: Spot): Stood<Thing> | undefined => {
    const turn = turnAt(wished);
    const at = refusalOf(accepting, thing, stood.length) ? null : snapped(accepting, thing, wished, turn, stood, beside);
    return at && turnAt(at) === turn ? { thing, at, turn, footing: thing.footing } : undefined;
  };
  for (const spot of spreadOver(accepting, dice, strays)) {
    const wished = overPatch(accepting.where, spot);
    for (const thing of shuffled(offers.filter(isWanted), dice)) {
      const one = standing(thing, wished);
      if (!one) continue;
      stood.push(one);
      break;
    }
  }
  return stood;
}
