/** @central The small things that people move, as they go over the line: the number of the thing, where it lies in its place and how it is turned, all whole numbers. One row holds as many of them as fit. A ledger says to one listener whatever they do not have yet and goes on until they confirm it, so whoever comes later hears of everything that was moved before, a row at a time. What comes in was sent by a stranger, so a row with a number that no thing could have is refused. */
import type { Vec3 } from '../math/vec3.ts';
import { PERSON_FIELDS } from './person-wire.ts';

export interface SharedThing {
  readonly thing: number;
  readonly at: Vec3;
  readonly turn: number;
}

export const THINGS_WIRE = { most: 1024, farthest: 1e5, mostTurn: 1e6 } as const;

const THING_FIELDS = 5;
const PER_ROW = Math.floor(PERSON_FIELDS / THING_FIELDS);

export type Things = ReadonlyMap<number, SharedThing>;

export const isSameThing = (one: SharedThing, other: SharedThing | undefined): boolean => other !== undefined && one.turn === other.turn && one.at.every((value, axis) => value === other.at[axis]);

export function thingsRow(things: readonly SharedThing[]): Int32Array {
  const row = new Int32Array(PERSON_FIELDS);
  things.slice(0, PER_ROW).forEach(({ thing, at, turn }, index) => row.set([thing + 1, ...at, turn], index * THING_FIELDS));
  return row;
}

const isThing = ({ thing, at, turn }: SharedThing): boolean => thing >= 0 && thing < THINGS_WIRE.most && at.every((value) => Math.abs(value) <= THINGS_WIRE.farthest) && Math.abs(turn) <= THINGS_WIRE.mostTurn;

export function thingsIn(row: Int32Array): readonly SharedThing[] | undefined {
  const things = Array.from({ length: PER_ROW }, (_, index) => row.subarray(index * THING_FIELDS, (index + 1) * THING_FIELDS))
    .filter(([number]) => number !== 0)
    .map(([number, x, y, z, turn]): SharedThing => ({ thing: number! - 1, at: [x!, y!, z!], turn: turn! }));
  return things.every(isThing) ? things : undefined;
}

export interface ThingsLedger {
  readonly confirm: (row: Int32Array | undefined) => void;
  readonly missing: (things: Things) => readonly SharedThing[];
}

export function createThingsLedger(): ThingsLedger {
  const known = new Map<number, SharedThing>();
  let confirmed: Int32Array | undefined;
  return {
    confirm: (row) => {
      if (!row || row === confirmed) return;
      confirmed = row;
      thingsIn(row)?.forEach((one) => known.set(one.thing, one));
    },
    missing: (things) => [...things.values()].filter((one) => !isSameThing(one, known.get(one.thing))),
  };
}
