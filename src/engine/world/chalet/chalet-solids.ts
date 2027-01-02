/** @central The kit the chalet is built from. A solid is a shape with a finish, a piece is a named thing made of solids: a wall, a sofa, a book. A piece says by its `bodies` what of it stops the feet and holds back the light, by its `lamps` what in it burns, and by `accepts` who may sit or lie on it and what may be put there. What has a `hold` is a thing of its own, and a piece it was laid on keeps it among its `things`, so it can be taken up again; what is `fast` stays where it is, so whatever is drawn can also be bumped into and lights the room. A piece is made round its own middle with its front along x, and `placed` puts it where it belongs. */
import type { Kindled } from '../../mappings/fire/index.ts';
import { type Accepting, type Drink, type Footing, type Hold, movedAccepting, type Taken } from '../../mappings/levels/index.ts';
import type { Box, Flat, Spot } from './chalet-measures.ts';
import type { FinishName } from './chalet-finishes.ts';

export type Seen = 'whole' | 'detail' | 'fine';
export type Axis = 0 | 1 | 2;

interface Worn {
  readonly finish: FinishName;
  readonly at: Spot;
  readonly turn?: number;
}

export interface Block extends Worn {
  readonly shape: 'block';
  readonly half: Spot;
  readonly round?: number;
  readonly runs?: Axis;
  readonly leans?: number;
  readonly fits?: boolean;
  readonly bound?: { readonly leans: number };
}

export interface Cushion extends Worn {
  readonly shape: 'cushion';
  readonly half: Spot;
  readonly round: number;
  readonly puffs: number;
  readonly leans?: number;
}

export interface Leaf extends Worn {
  readonly shape: 'leaf';
  readonly form: 'leaf' | 'petal';
  readonly long: number;
  readonly wide: number;
  readonly leans?: number;
}

export interface Turned extends Worn {
  readonly shape: 'turned';
  readonly outline: readonly (readonly [radius: number, up: number])[];
  readonly oval?: number;
  readonly faces?: 'up' | 'front';
}

export interface Rod extends Worn {
  readonly shape: 'rod';
  readonly path: readonly Spot[];
  readonly thick: number;
  readonly corners?: number;
}

export interface Cloth extends Worn {
  readonly shape: 'cloth';
  readonly path: readonly (readonly [x: number, y: number])[];
  readonly wide: number;
  readonly folds: number;
  readonly deep: number;
  readonly hollow?: number;
}

export interface Panel extends Worn {
  readonly shape: 'panel';
  readonly outline: readonly (readonly [z: number, y: number])[];
  readonly thick: number;
  readonly runs?: 'up' | 'aside';
}

export interface Slope extends Worn {
  readonly shape: 'slope';
  readonly x: readonly [number, number];
  readonly down: readonly [number, number];
  readonly over: readonly [low: number, top: number];
  readonly side: -1 | 1;
  readonly runs: 'along' | 'down';
}

export type Solid = Block | Cushion | Leaf | Turned | Rod | Cloth | Panel | Slope;

export interface Lamp {
  readonly at: Spot;
  readonly power: number;
  readonly burns: 'always' | 'at dusk';
}

export interface Pane {
  readonly corners: readonly Spot[];
  readonly isInRoom?: boolean;
}

export interface Body {
  readonly box: Box;
  readonly at: Flat;
  readonly turn: number;
}

export interface Thing {
  readonly name: string;
  readonly at: Spot;
  readonly turn: number;
  readonly footing: Footing;
  readonly tall: number;
  readonly hold: Hold;
  readonly drink?: Drink;
  readonly solids: readonly Solid[];
}

export interface Piece {
  readonly name: string;
  readonly seen: Seen;
  readonly solids: readonly Solid[];
  readonly bodies: readonly Body[];
  readonly lamps: readonly Lamp[];
  readonly flames: readonly Kindled[];
  readonly panes: readonly Pane[];
  readonly accepts: readonly Accepting[];
  readonly things: readonly Thing[];
  readonly fast: readonly Taken[];
}

export type PieceMade = Pick<Piece, 'name' | 'solids'> & { readonly seen?: Seen; readonly bodies?: readonly Box[]; readonly lamps?: readonly Lamp[]; readonly flames?: readonly Kindled[]; readonly panes?: readonly Pane[]; readonly accepts?: readonly Accepting[]; readonly hold?: Hold; readonly drink?: Drink; readonly things?: readonly Thing[]; readonly fast?: readonly Taken[] };

export const turnedBy = ([x, y, z]: Spot, turn: number): Spot => [x * Math.cos(turn) - z * Math.sin(turn), y, x * Math.sin(turn) + z * Math.cos(turn)];
const movedBy = (at: Spot, [x, y, z]: Spot, turn: number): Spot => {
  const [ax, ay, az] = turnedBy(at, turn);
  return [ax + x, ay + y, az + z];
};

export const movedThing = (thing: Thing, to: Spot, turn: number): Thing => ({ ...thing, at: movedBy(thing.at, to, turn), turn: thing.turn + turn });
export const thingSolids = ({ name, solids, at, turn }: Thing): readonly Solid[] => placed({ name, solids }, at, turn).solids;

interface Reach {
  readonly out: readonly [x: number, z: number];
  readonly from: number;
  readonly to: number;
  readonly isRound: boolean;
}

function solidReach(solid: Solid): Reach | null {
  const [x, y, z] = solid.at;
  switch (solid.shape) {
    case 'block':
    case 'cushion': {
      const [hx, hy, hz] = solid.half;
      const [cos, sin] = [Math.abs(Math.cos(solid.turn ?? 0)), Math.abs(Math.sin(solid.turn ?? 0))];
      return { out: [Math.abs(x) + hx * cos + hz * sin, Math.abs(z) + hx * sin + hz * cos], from: y - hy, to: y + hy, isRound: false };
    }
    case 'turned': {
      const radius = Math.max(...solid.outline.map(([wide]) => wide));
      const ups = solid.outline.map(([, up]) => up);
      return { out: [Math.abs(x) + radius, Math.abs(z) + radius], from: y + Math.min(...ups), to: y + Math.max(...ups), isRound: true };
    }
    case 'rod': {
      const { path, thick } = solid;
      return { out: [Math.max(...path.map(([px]) => Math.abs(px + x))) + thick, Math.max(...path.map(([, , pz]) => Math.abs(pz + z))) + thick], from: Math.min(...path.map(([, up]) => up)) + y - thick, to: Math.max(...path.map(([, up]) => up)) + y + thick, isRound: false };
    }
    default: return null;
  }
}

const STANDS_ON = 0.05;

export function sizeOf(solids: readonly Solid[]): Pick<Thing, 'footing' | 'tall'> {
  const reaches = solids.flatMap((solid) => solidReach(solid) ?? []);
  const low = Math.min(...reaches.map(({ from }) => from));
  const beneath = reaches.filter(({ from }) => from < low + STANDS_ON);
  return {
    footing: { out: [Math.max(0, ...beneath.map(({ out }) => out[0])), Math.max(0, ...beneath.map(({ out }) => out[1]))], isRound: beneath.every(({ isRound }) => isRound) },
    tall: Math.max(0, ...reaches.map(({ to }) => to)),
  };
}

export function placed({ name, solids, seen = 'detail', bodies = [], lamps = [], flames = [], panes = [], accepts = [], things = [], fast = [] }: PieceMade, to: Spot = [0, 0, 0], turn = 0): Piece {
  return {
    name,
    seen,
    solids: solids.map((solid): Solid => ({ ...solid, at: movedBy(solid.at, to, turn), turn: (solid.turn ?? 0) + turn })),
    bodies: bodies.map(({ low, high }): Body => ({ box: { low: [low[0], low[1] + to[1], low[2]], high: [high[0], high[1] + to[1], high[2]] }, at: [to[0], to[2]], turn })),
    lamps: lamps.map((lamp): Lamp => ({ ...lamp, at: movedBy(lamp.at, to, turn) })),
    flames: flames.map((flame): Kindled => ({ ...flame, from: movedBy(flame.from, to, turn), to: movedBy(flame.to, to, turn) })),
    panes: panes.map(({ corners, ...pane }): Pane => ({ ...pane, corners: corners.map((corner) => movedBy(corner, to, turn)) })),
    accepts: accepts.map((each) => movedAccepting(each, to, turn)),
    things: things.map((thing) => movedThing(thing, to, turn)),
    fast: fast.map((each) => ({ ...each, at: movedBy(each.at, to, turn), turn: each.turn + turn })),
  };
}

type Range = readonly [number, number];
type BlockWish = Partial<Omit<Block, 'shape' | 'finish' | 'at' | 'half'>>;

export const block = (x: Range, y: Range, z: Range, finish: FinishName, wish: BlockWish = {}): Block => ({ shape: 'block', at: [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2], half: [Math.abs(x[1] - x[0]) / 2, Math.abs(y[1] - y[0]) / 2, Math.abs(z[1] - z[0]) / 2], finish, ...wish });
export const cushion = (at: Spot, half: Spot, finish: FinishName, wish: Partial<Pick<Cushion, 'round' | 'puffs' | 'leans' | 'turn'>> = {}): Cushion => ({ shape: 'cushion', at, half, finish, round: Math.min(...half) * 0.75, puffs: 0.12, ...wish });
export const turned = (at: Spot, finish: FinishName, outline: Turned['outline'], wish: Partial<Pick<Turned, 'oval' | 'faces'>> = {}): Turned => ({ shape: 'turned', at, finish, outline, ...wish });
export const rod = (path: readonly Spot[], thick: number, finish: FinishName, corners?: number): Rod => ({ shape: 'rod', at: [0, 0, 0], path, thick, finish, ...(corners && { corners }) });
export const leaf = (at: Spot, [long, wide]: readonly [number, number], finish: FinishName, form: Leaf['form'], turn: number, leans: number): Leaf => ({ shape: 'leaf', at, long, wide, finish, form, turn, leans });
export const around = (middle: number, wide: number): Range => [middle - wide / 2, middle + wide / 2];
