/** @central What lies about in a built place and what it may lie on, for whoever takes things up and puts them down. A place hands over its frame, every patch that accepts something, its small things in their own order, and what stands fast among them. A thing is known by its number in that order, which comes from the seed alone, so two people who meet in the same house mean the same cup. */
import type { Accepting, Footing, Hold, Spot, Taken } from '../mappings/levels/index.ts';
import type { BuiltFrame } from './bridges/bridge-ground.ts';

export const THING_ROW_FLOATS = 8;
export const THING_LEASH = { out: 2, atArm: 1 } as const;

export interface LaidThing {
  readonly name: string;
  readonly at: Spot;
  readonly turn: number;
  readonly footing: Footing;
  readonly tall: number;
  readonly hold: Hold;
}

export interface LaidPlace {
  readonly frame: BuiltFrame;
  readonly reach: number;
  readonly accepts: readonly Accepting[];
  readonly things: readonly LaidThing[];
  readonly fast: readonly Taken[];
}

type Laden = Pick<LaidPlace, 'accepts' | 'things' | 'fast'>;

export const laidOut = (pieces: readonly Laden[]): Laden => ({
  accepts: pieces.flatMap(({ accepts }) => accepts),
  things: pieces.flatMap(({ things }) => things),
  fast: pieces.flatMap(({ fast }) => fast),
});
