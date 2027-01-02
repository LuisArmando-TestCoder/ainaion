/** @central Where feet go in a chalet, as short straight walks worked out from its plan: from the steps to the door, out on the jetty, in to the stairs, up and round the loft, to the back door and before the hearth. Wood is worn along them in its paint (shaders/chalet-matter.wgsl.ts) and in its shape (mesh/chalet/chalet-shapes.ts), both by how far a spot is from the nearest walk: `troddenOn` tells it here. CHALET_WALKS says how far to each side a walk wears, between which shares of that it fades, and how many walks a house may have. */
import { smoothstep } from '../../math/smoothstep.ts';
import type { House, Spot } from './chalet-measures.ts';

export const CHALET_WALKS = { most: 8, reach: 0.62, wears: [0.25, 1] } as const;

export interface Walk {
  readonly from: Spot;
  readonly to: Spot;
}

const middleOf = ([low, high]: readonly [number, number]): number => (low + high) / 2;

export function walksOf({ plan: { room, glazing, stairs, loft, backDoor, deck, jetty, hearth } }: House): readonly Walk[] {
  const [door, flight, pier] = [middleOf(glazing.open), middleOf(stairs.sides), middleOf(jetty.sides)];
  const threshold: Spot = [room.front, 0, door];
  const foot: Spot = [stairs.foot, 0, flight];
  const head: Spot = [stairs.foot - (stairs.steps - 1) * stairs.going, loft.floor, flight];
  const shore: Spot = [deck.front, deck.top, pier];
  return [
    { from: [deck.front + deck.going, deck.top, middleOf(deck.steps)], to: threshold },
    { from: threshold, to: shore },
    { from: shore, to: [deck.front + jetty.long, deck.top, pier] },
    { from: threshold, to: foot },
    { from: foot, to: head },
    { from: head, to: [room.back + 1, loft.floor, 0] },
    { from: foot, to: [room.back, 0, middleOf(backDoor.sides)] },
    { from: [hearth.front + 0.9, 0, hearth.sides[0]], to: [hearth.front + 0.9, 0, hearth.sides[1]] },
  ];
}

const nearestOn = ({ from, to }: Walk, at: Spot): number => {
  const way = to.map((value, axis) => value - from[axis]!);
  const share = Math.max(0, Math.min(1, at.reduce((sum, value, axis) => sum + (value - from[axis]!) * way[axis]!, 0) / Math.max(1e-4, way.reduce((sum, value) => sum + value * value, 0))));
  return Math.hypot(...at.map((value, axis) => value - from[axis]! - way[axis]! * share));
};

export function troddenOn(house: House): (at: Spot) => number {
  const walks = walksOf(house);
  return (at) => 1 - smoothstep(...CHALET_WALKS.wears, Math.min(...walks.map((walk) => nearestOn(walk, at))) / CHALET_WALKS.reach);
}
