/** @central How the floating book behaves. Alone it hovers closed and turns slowly round. When someone comes near it wakes: it opens, lets a few pages fly over up to the place where it was last read, turns to face them and now and then turns a page by itself. One row of numbers tells the picture everything: where it is, its heading, how open it is, how far it nods, how many sheets lie on the left, and how far each flying leaf has come. */
import type { Vec3 } from '../math/vec3.ts';
import { createRng } from '../rng/rng.ts';

export const BOOK_WAYS = {
  wakesWithin: 6.5,
  sleepsBeyond: 8,
  opensPerSecond: 1.5,
  facesPerSecond: 2.2,
  idleTurn: 0.35,
  bob: 0.045,
  bobSeconds: 5.2,
  nod: 0.05,
  leafSeconds: 1.5,
  leafApart: 0.24,
  flurry: 3,
  rests: { least: 14, most: 22 },
} as const;

export const BOOK_ROW = { at: 0, yaw: 3, open: 4, nod: 5, sheet: 6, flying: 7, leaves: 8, floats: 12 } as const;
const MOST_FLYING = BOOK_ROW.floats - BOOK_ROW.leaves - 1;

interface BookState {
  readonly now: number;
  readonly yaw: number;
  readonly open: number;
  readonly isAwake: boolean;
  readonly sheet: number;
  readonly flying: readonly number[];
  readonly waiting: number;
  readonly nextIn: number;
}

export interface FloatingBook {
  readonly step: (being: Vec3, seconds: number) => void;
  readonly row: () => Float32Array;
  readonly keep: () => () => void;
}

const settled = (from: number, to: number, perSecond: number, seconds: number): number => from + (to - from) * (1 - Math.exp(-perSecond * seconds));
const nearestTurn = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

export function createFloatingBook(home: Vec3, seed: number): FloatingBook {
  const { wakesWithin, sleepsBeyond, rests } = BOOK_WAYS;
  const row = new Float32Array(BOOK_ROW.floats);
  let state: BookState = { now: 0, yaw: Math.PI, open: 0, isAwake: false, sheet: 0, flying: [], waiting: 0, nextIn: 0 };

  const restFor = (sheet: number): number => rests.least + (rests.most - rests.least) * createRng(seed + sheet)();

  const flown = ({ flying, waiting, nextIn, sheet }: BookState, seconds: number, isOpen: boolean): Pick<BookState, 'flying' | 'waiting' | 'nextIn' | 'sheet'> => {
    const moved = flying.map((share) => share + seconds / BOOK_WAYS.leafSeconds);
    const landed = moved.filter((share) => share >= 1).length;
    const aloft = moved.slice(landed);
    const left = nextIn - seconds;
    const kept = { sheet: sheet + landed, flying: aloft, waiting, nextIn: left };
    if (!isOpen || left > 0 || aloft.length >= MOST_FLYING) return kept;
    if (waiting === 0) return { ...kept, waiting: 1, nextIn: restFor(kept.sheet) };
    return { ...kept, flying: [...aloft, 0], waiting: waiting - 1, nextIn: waiting > 1 ? BOOK_WAYS.leafApart : 0 };
  };

  const write = (): void => {
    const sway = (state.now / BOOK_WAYS.bobSeconds) * 2 * Math.PI;
    row.fill(0);
    row.set([home[0], home[1] + BOOK_WAYS.bob * Math.sin(sway), home[2], state.yaw, state.open, BOOK_WAYS.nod * Math.sin(sway * 0.6 + 1), state.sheet, state.flying.length, ...state.flying]);
  };
  write();

  return {
    row: () => row,
    keep: () => {
      const kept = state;
      return () => {
        state = kept;
        write();
      };
    },
    step: (being, seconds) => {
      const [dx, dz] = [being[0] - home[0], being[2] - home[2]];
      const metres = Math.hypot(dx, being[1] - home[1], dz);
      const isAwake = metres < (state.isAwake ? sleepsBeyond : wakesWithin);
      const wakes = isAwake && !state.isAwake;
      const yaw = isAwake ? settled(state.yaw, state.yaw + nearestTurn(Math.atan2(dx, dz) - state.yaw), BOOK_WAYS.facesPerSecond, seconds) : state.yaw + BOOK_WAYS.idleTurn * seconds;
      const roused = wakes ? { ...state, sheet: state.sheet - BOOK_WAYS.flurry, waiting: BOOK_WAYS.flurry, nextIn: 1 } : state;
      state = { ...roused, ...flown(roused, seconds, isAwake), now: state.now + seconds, yaw, isAwake, open: settled(state.open, isAwake || state.flying.length > 0 ? 1 : 0, BOOK_WAYS.opensPerSecond, seconds) };
      write();
    },
  };
}
