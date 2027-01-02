/** @central Where feet go in a chalet, as short straight walks worked out from its plan: from the steps to the door, out on the jetty, in to the stairs, up and round the loft, to the back door and before the hearth. Wood is worn along them (shaders/chalet-wood.wgsl.ts). CHALET_WALKS says how far to each side a walk wears and how many a house may have. */
import type { House, Spot } from './chalet-measures.ts';

export const CHALET_WALKS = { most: 8, reach: 0.62 } as const;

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
