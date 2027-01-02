/** @central What of a room is worth its shape from where one stands. The walls and the plain self of every piece of furniture lie in one buffer. The full shape of a piece is only made when an eye comes within reach of it, in a buffer of its own. A shelf full of books or bottles is a painted board only for an eye outside the room and beyond `painted`; within the room every one of them is a body of its own, from wherever one looks. `seenOf` tells them apart, leaves out whatever is not in view, and joins neighbours so that the card is asked as seldom as possible. HOTEL_REACH says until where a piece keeps its shape. */
import { type Plane, sphereTouches } from '../../math/frustum.ts';
import { length, type Vec3 } from '../../math/vec3.ts';
import type { Block } from '../../world/burrow/index.ts';
import type { Furnished, Furnishing } from '../../world/hotel/index.ts';
import { CORNER_FLOATS } from './hotel-corners.ts';
import { HELD } from './hotel-solids.ts';

export const HOTEL_REACH = { books: 2.2, piece: 2.4, painted: 5, slack: 0.06 } as const;

export interface Span {
  readonly from: number;
  readonly count: number;
}

export interface MeshPiece {
  readonly box: Block;
  readonly until: number;
  readonly plain: Span;
  readonly painted?: Span;
  readonly near: () => Float32Array<ArrayBuffer>;
}

export interface CellMesh {
  readonly air: Block;
  readonly floats: Float32Array<ArrayBuffer>;
  readonly shell: Span;
  readonly pieces: readonly MeshPiece[];
}

export interface Reached {
  readonly things: Furnishing;
  readonly until: number;
  readonly isHeld: boolean;
}

export const isHeld = ({ paint }: Furnished['blocks'][number]): boolean => HELD.has(paint);
const AXES = [0, 1, 2] as const;
const meanOf = (spots: readonly Vec3[]): Vec3 => AXES.map((axis) => spots.reduce((sum, at) => sum + at[axis] / spots.length, 0)) as unknown as Vec3;
const sizeOf = ({ low, high }: Block): number => AXES.reduce<number>((size, axis) => size * (high[axis] - low[axis]), 1);

export function reachedIn({ stands, blocks, turned, rods, plates, sheets, sprouts }: Furnished): readonly Reached[] {
  const order = [...stands].sort((one, other) => sizeOf(one) - sizeOf(other));
  const standOf = (at: Vec3): Block | undefined => order.find(({ low, high }) => AXES.every((axis) => at[axis] > low[axis] - HOTEL_REACH.slack && at[axis] < high[axis] + HOTEL_REACH.slack));
  const byStand = <T>(parts: readonly T[], placeOf: (part: T) => Vec3): Map<Block | undefined, readonly T[]> => {
    const stood = new Map<Block | undefined, T[]>();
    for (const part of parts) {
      const stand = standOf(placeOf(part));
      stood.set(stand, [...(stood.get(stand) ?? []), part]);
    }
    return stood;
  };
  const [books, others] = [blocks.filter(isHeld), blocks.filter((each) => !isHeld(each))];
  const solid = byStand(others, ({ low, high }) => meanOf([low, high]));
  const round = byStand(turned, ({ at, outline }) => [at[0], at[1] + (outline[0]![1] + outline.at(-1)![1]) / 2, at[2]]);
  const bent = byStand(rods, ({ points }) => meanOf(points));
  const cut = byStand(plates, ({ outer }) => meanOf(outer));
  const hung = byStand(sheets, ({ at }) => at(0.5, 0.5));
  const grown = byStand(sprouts, ({ foot }) => foot);
  const pieces = [...order, undefined].map((stand): Furnishing => ({ blocks: solid.get(stand) ?? [], turned: round.get(stand) ?? [], rods: bent.get(stand) ?? [], plates: cut.get(stand) ?? [], sheets: hung.get(stand) ?? [], sprouts: grown.get(stand) ?? [] }));
  return [...books.map((each): Reached => ({ things: { blocks: [each] }, until: HOTEL_REACH.books, isHeld: true })), ...pieces.filter((things) => Object.values(things).some((parts) => parts.length > 0)).map((things): Reached => ({ things, until: HOTEL_REACH.piece, isHeld: false }))];
}

function boxOf(floats: Float32Array): Block {
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let at = 0; at < floats.length; at += CORNER_FLOATS) for (const axis of AXES) {
    low[axis] = Math.min(low[axis]!, floats[at + axis]!);
    high[axis] = Math.max(high[axis]!, floats[at + axis]!);
  }
  return { low: low as unknown as Vec3, high: high as unknown as Vec3 };
}

export interface LaidPiece extends Pick<MeshPiece, 'until' | 'near'> {
  readonly plain: Float32Array;
  readonly painted?: Float32Array;
}

export function joinedCell(air: Block, shell: Float32Array, laid: readonly LaidPiece[]): CellMesh {
  const painted = laid.flatMap(({ painted: each }) => (each ? [each] : []));
  const parts = [shell, ...laid.map(({ plain }) => plain), ...painted];
  const floats = new Float32Array(parts.reduce((sum, each) => sum + each.length, 0));
  let filled = 0;
  const spans = new Map(parts.map((each): readonly [Float32Array, Span] => {
    floats.set(each, filled);
    filled += each.length;
    return [each, { from: (filled - each.length) / CORNER_FLOATS, count: each.length / CORNER_FLOATS }];
  }));
  return { air, floats, shell: spans.get(shell)!, pieces: laid.map(({ plain, painted: board, until, near }): MeshPiece => ({ box: boxOf(plain), until, near, plain: spans.get(plain)!, ...(board && { painted: spans.get(board)! }) })) };
}

const awayFrom = ({ low, high }: Block, eye: Vec3): number => length(AXES.map((axis) => Math.max(low[axis] - eye[axis], 0, eye[axis] - high[axis])) as unknown as Vec3);

const joined = (spans: readonly Span[]): readonly Span[] => spans.reduce<readonly Span[]>((all, span) => {
  const last = all.at(-1);
  return last !== undefined && last.from + last.count === span.from ? [...all.slice(0, -1), { from: last.from, count: last.count + span.count }] : [...all, span];
}, []);

const inView = ({ low, high }: Block, planes: readonly Plane[]): boolean => sphereTouches(planes, meanOf([low, high]), length(AXES.map((axis) => high[axis] - low[axis]) as unknown as Vec3) / 2 + HOTEL_REACH.slack);

export function seenOf({ air, shell, pieces }: Pick<CellMesh, 'air' | 'shell' | 'pieces'>, eye: Vec3, planes: readonly Plane[]): { readonly plain: readonly Span[]; readonly near: readonly number[] } {
  const seen = [...pieces.entries()].filter(([, { box }]) => inView(box, planes));
  const isInRoom = awayFrom(air, eye) === 0;
  const isNear = ({ box, until }: MeshPiece): boolean => awayFrom(box, eye) < until;
  const farSelf = ({ box, plain, painted = plain }: MeshPiece): Span => (isInRoom || awayFrom(box, eye) < HOTEL_REACH.painted ? plain : painted);
  return { plain: joined([shell, ...seen.filter(([, piece]) => !isNear(piece)).map(([, piece]) => farSelf(piece))]), near: seen.filter(([, piece]) => isNear(piece)).map(([nth]) => nth) };
}
