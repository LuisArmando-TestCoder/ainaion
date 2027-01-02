/** @central Which hand may hold what. A thing that is carried says what it is, which hands it wants now and how to put itself away; ACCEPTS says which hands take it and where on the body it rests. `keepApart` is the whole rule: a hand holds one thing, and whoever asked last has it, so the thing that was there goes to its own place. Nobody is refused and nothing stops what the being is doing. A new thing needs one line in ACCEPTS and no rule of its own. */
import { SIDES, type Side } from '../body/anatomy.ts';

export type CarriedName = 'book' | 'staff' | 'board';
export type RestingPlace = 'belt, by the right hand' | 'belt, by the left hand' | 'back';

export interface Accepted {
  readonly alone: Side;
  readonly rests: RestingPlace;
}

export const ACCEPTS: Readonly<Record<CarriedName, Accepted>> = {
  book: { alone: 'L', rests: 'belt, by the right hand' },
  staff: { alone: 'R', rests: 'back' },
  board: { alone: 'R', rests: 'belt, by the left hand' },
};

export const BOTH_HANDS: readonly Side[] = SIDES;
export const NO_HANDS: readonly Side[] = [];
export const handOf = (name: CarriedName): readonly Side[] => [ACCEPTS[name].alone];

export interface CarriedThing {
  readonly name: CarriedName;
  readonly claims: () => readonly Side[];
  readonly putAway: () => void;
}

export interface Carrying {
  readonly keepApart: () => void;
  readonly busy: () => Readonly<Record<Side, boolean>>;
}

export function createCarrying(things: readonly CarriedThing[]): Carrying {
  const before = new Map<CarriedName, number>();
  let asked: readonly CarriedThing[] = things;
  return {
    keepApart: () => {
      const asks = things.filter((thing) => thing.claims().length > (before.get(thing.name) ?? 0));
      asked = [...asks, ...asked.filter((thing) => !asks.includes(thing))];
      const taken = new Set<Side>();
      asked.forEach((thing) => {
        const wants = thing.claims();
        if (wants.some((side) => taken.has(side))) thing.putAway();
        else wants.forEach((side) => taken.add(side));
      });
      things.forEach((thing) => before.set(thing.name, thing.claims().length));
    },
    busy: () => {
      const held = things.flatMap((thing) => thing.claims());
      return { L: held.includes('L'), R: held.includes('R') };
    },
  };
}
