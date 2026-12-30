/** @central What the two ends of the line of company say besides people. The relay says who is here, which seat is one's own and how far the last word was put aside by the rule that keeps people apart. The browser says how late it shows the others. A note goes with every packet, so none of it can be missed. */
import { scale, type Vec3 } from '../math/vec3.ts';
import type { LengthOf } from './delta-line.ts';
import { PERSON_FIELDS } from './person-wire.ts';

export const SEATS_MOST = 16;
export const NOTE_SLOT = 31;
export const OWN_SLOT = 0;
const NOTE_FIELDS = 6;
const PER_UNIT = 1000;

export const lengthOf: LengthOf = (slot) => {
  if (slot === NOTE_SLOT) return NOTE_FIELDS;
  return slot < SEATS_MOST ? PERSON_FIELDS : undefined;
};

export interface RelayNote {
  readonly here: readonly number[];
  readonly seat: number;
  readonly shift: Vec3;
}

export const relayNote = ({ here, seat, shift }: RelayNote): Int32Array => Int32Array.from([...shift.map((metres) => Math.round(metres * PER_UNIT)), seat, here.reduce((bits, one) => bits | (1 << one), 0), 0]);

export const readRelayNote = (row: Int32Array): RelayNote => ({
  here: Array.from({ length: SEATS_MOST }, (_, seat) => seat).filter((seat) => (row[4]! & (1 << seat)) !== 0),
  seat: row[3]!,
  shift: scale([row[0]!, row[1]!, row[2]!], 1 / PER_UNIT),
});

export const browserNote = (behind: number): Int32Array => Int32Array.from([Math.round(behind * PER_UNIT), 0, 0, 0, 0, 0]);
export const behindIn = (row: Int32Array | undefined): number => (row ? Math.max(0, row[0]! / PER_UNIT) : 0);
