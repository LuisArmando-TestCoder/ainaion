/** @central The kit the chalet is built from. A solid is a shape with a finish, a piece is a named thing made of solids: a wall, a sofa, a book. A piece says by its `bodies` what of it stops the feet and holds back the light, and by its `lamps` what in it burns, so whatever is drawn can also be bumped into and lights the room. A piece is made round its own middle with its front along x, and `placed` puts it where it belongs. */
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

export interface Flame {
  readonly at: Spot;
  readonly wide: number;
  readonly tall: number;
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

export interface Piece {
  readonly name: string;
  readonly seen: Seen;
  readonly solids: readonly Solid[];
  readonly bodies: readonly Body[];
  readonly lamps: readonly Lamp[];
  readonly flames: readonly Flame[];
  readonly panes: readonly Pane[];
}

export type PieceMade = Pick<Piece, 'name' | 'solids'> & { readonly seen?: Seen; readonly bodies?: readonly Box[]; readonly lamps?: readonly Lamp[]; readonly flames?: readonly Flame[]; readonly panes?: readonly Pane[] };

export const turnedBy = ([x, y, z]: Spot, turn: number): Spot => [x * Math.cos(turn) - z * Math.sin(turn), y, x * Math.sin(turn) + z * Math.cos(turn)];
const movedBy = (at: Spot, [x, y, z]: Spot, turn: number): Spot => {
  const [ax, ay, az] = turnedBy(at, turn);
  return [ax + x, ay + y, az + z];
};

export function placed({ name, solids, seen = 'detail', bodies = [], lamps = [], flames = [], panes = [] }: PieceMade, to: Spot = [0, 0, 0], turn = 0): Piece {
  return {
    name,
    seen,
    solids: solids.map((solid): Solid => ({ ...solid, at: movedBy(solid.at, to, turn), turn: (solid.turn ?? 0) + turn })),
    bodies: bodies.map(({ low, high }): Body => ({ box: { low: [low[0], low[1] + to[1], low[2]], high: [high[0], high[1] + to[1], high[2]] }, at: [to[0], to[2]], turn })),
    lamps: lamps.map((lamp): Lamp => ({ ...lamp, at: movedBy(lamp.at, to, turn) })),
    flames: flames.map((flame): Flame => ({ ...flame, at: movedBy(flame.at, to, turn) })),
    panes: panes.map(({ corners, ...pane }): Pane => ({ ...pane, corners: corners.map((corner) => movedBy(corner, to, turn)) })),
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
