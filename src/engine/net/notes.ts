/** @central What the two ends of the line of company say besides people. The relay says who is here, which seat and which colour are one's own, and how far the last word was put aside by the rule that keeps people apart. The browser says how late it shows the others. A note goes with every packet, so none of it can be missed. Each side also says what it knows besides people, what a person has with them (belongings-wire.ts) and moved things, and rows about those go only to a side that said so: a page or a relay from before they were shared is never told of them and works on as it did. Things use the slot that nobody else can fill: nobody is told of themselves, so to each listener their own seat is free. The browser also says where the portal that it looks through comes out, so that it hears at once of whoever moves there. */
import { scale, type Vec3 } from '../math/vec3.ts';
import type { LengthOf } from './delta-line.ts';
import { isColour, NO_COLOUR } from './person-colour.ts';
import { PERSON_FIELDS } from './person-wire.ts';
import { BELONGINGS_FIELDS } from './belongings-wire.ts';

export const SEATS_MOST = 16;
export const NOTE_SLOT = 31;
export const OWN_SLOT = 0;
const NOTE_FIELDS = 6;
const NOWHERE: Vec3 = [0, 0, 0];
const PER_UNIT = 1000;
const KNOWS = { things: 2, belongings: 4 } as const;
const KNOWS_ALL = KNOWS.things | KNOWS.belongings;
const COLOUR_FROM = 8;
const COLOUR_BITS = 0xff;
const knows = (told: number | undefined, what: keyof typeof KNOWS): boolean => ((told ?? 0) & KNOWS[what]) !== 0;
const FIRST_BELONGINGS_SLOT = SEATS_MOST;

export const OWN_THINGS_SLOT = OWN_SLOT + 1;
export const OWN_BELONGINGS_SLOT = FIRST_BELONGINGS_SLOT;
export const belongingsSlotOf = (holder: number, listener: number): number => FIRST_BELONGINGS_SLOT + (holder < listener ? holder : holder - 1);
export const belongingsHolderIn = (slot: number, listener: number): number => slot - FIRST_BELONGINGS_SLOT + (slot - FIRST_BELONGINGS_SLOT < listener ? 0 : 1);

export const lengthOf: LengthOf = (slot) => {
  if (slot === NOTE_SLOT) return NOTE_FIELDS;
  return slot < SEATS_MOST ? PERSON_FIELDS : BELONGINGS_FIELDS;
};

export interface RelayNote {
  readonly here: readonly number[];
  readonly seat: number;
  readonly shift: Vec3;
  readonly colour: number;
}

export const relayNote = ({ here, seat, shift, colour }: RelayNote): Int32Array => Int32Array.from([...shift.map((metres) => Math.round(metres * PER_UNIT)), seat, here.reduce((bits, one) => bits | (1 << one), 0), KNOWS_ALL | (colour << COLOUR_FROM)]);

const ownColourIn = (told: number): number => {
  const colour = (told >> COLOUR_FROM) & COLOUR_BITS;
  return isColour(colour) ? colour : NO_COLOUR;
};

export const readRelayNote = (row: Int32Array): RelayNote => ({
  here: Array.from({ length: SEATS_MOST }, (_, seat) => seat).filter((seat) => (row[4]! & (1 << seat)) !== 0),
  seat: row[3]!,
  shift: scale([row[0]!, row[1]!, row[2]!], 1 / PER_UNIT),
  colour: ownColourIn(row[5]!),
});

export const relayKnowsBelongings = (row: Int32Array): boolean => knows(row[5], 'belongings');
export const relayKnowsThings = (row: Int32Array): boolean => knows(row[5], 'things');

export interface BrowserNote {
  readonly behind: number;
  readonly looksAt: Vec3 | undefined;
}

export const browserNote = ({ behind, looksAt = NOWHERE }: BrowserNote): Int32Array => Int32Array.from([Math.round(behind * PER_UNIT), KNOWS_ALL, ...looksAt.map(Math.round), 0]);
export const browserKnowsBelongings = (row: Int32Array | undefined): boolean => knows(row?.[1], 'belongings');
export const browserKnowsThings = (row: Int32Array | undefined): boolean => knows(row?.[1], 'things');
export const looksAtIn = (row: Int32Array | undefined): Vec3 | undefined => (row && (row[2] || row[3] || row[4]) ? [row[2]!, row[3]!, row[4]!] : undefined);
export const behindIn = (row: Int32Array | undefined): number => (row ? Math.max(0, row[0]! / PER_UNIT) : 0);
