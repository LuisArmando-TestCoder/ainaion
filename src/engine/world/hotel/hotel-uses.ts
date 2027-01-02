/** @central Who may use a piece of the hotel, told in the words of its maker: how far it reaches ahead and aside, how high its top lies, and the way it faces. From that it says what the piece accepts in the space of the whole hotel, whichever way its room was turned or mirrored. */
import { type Accepting, LEVEL_0, movedAccepting, type Softness, takesSitter, takesSleeper, takesThings } from '../../mappings/levels/index.ts';
import type { Reach } from '../burrow/index.ts';
import type { Placed } from './hotel-pieces.ts';

export type Way = 1 | -1;
export type Looks = readonly [ahead: Way, aside: 0] | readonly [ahead: 0, aside: Way];
export interface Top {
  readonly ahead: Reach;
  readonly aside: Reach;
  readonly tall: number;
}
export interface SoftTop extends Top {
  readonly on: Softness;
}

const middleOfReach = ([from, to]: Reach): number => (from + to) / 2;
const halfOfReach = ([from, to]: Reach): number => Math.abs(to - from) / 2;
const reaching = (at: number, way: number, [from, to]: Reach): Reach => (way < 0 ? [at - to, at - from] : [at + from, at + to]);

export const facing = (place: Placed, ahead: number, aside: number, [onward, beside]: Looks): Placed => (along, up, across, paint, manner) => (onward === 0 ? place(reaching(ahead, 1, across), up, reaching(aside, beside, along), paint, manner) : place(reaching(ahead, onward, along), up, reaching(aside, 1, across), paint, manner));

export const drawnUp = (edge: number, way: Way, deep: number): number => edge + way * (LEVEL_0.sits.stepsIn + deep / 2);

function facedOn(place: Placed, { ahead, aside }: Top, way: Way, made: (deep: number, half: number) => Accepting): Accepting {
  const on = (along: number): readonly [number, number, number] => place([along, along], [0, 0], [middleOfReach(aside), middleOfReach(aside)], 'wood').low;
  const [here, there] = [on(middleOfReach(ahead)), on(middleOfReach(ahead) + way)];
  return movedAccepting(made(halfOfReach(ahead), halfOfReach(aside)), here, Math.atan2(there[2] - here[2], there[0] - here[0]));
}

export const sitsOn = (place: Placed, top: SoftTop, way: Way = 1): Accepting => facedOn(place, top, way, (deep, half) => takesSitter({ front: deep, back: -deep, tall: top.tall, half, on: top.on }));
export const liesOn = (place: Placed, top: Top, way: Way = -1): Accepting => facedOn(place, top, way, (deep, half) => takesSleeper({ tall: top.tall, half, deep }));
export const laysOn = (place: Placed, top: Top): Accepting => facedOn(place, top, 1, (deep, half) => takesThings({ tall: top.tall, half, deep }));
