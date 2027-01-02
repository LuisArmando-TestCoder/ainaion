/** @central Where the things of a chalet go. Every place is told by the walls, the hearth and the glass of the plan it stands in, never as a number in the open, so the rooms fill themselves for a house of any size. Whoever comes first has the room: a thing that would stand in another, in a wall, under too low a roof or on a way that must stay free (`waysIn`) is left out, which is why no two things ever meet. */
import { boxOf, type Box, type House, type Spot } from './chalet-measures.ts';
import { armchair, bed, bench, bookcase, chairsAbout, chandelier, chest, coffeeTable, curtain, diningTable, flowerPot, floorLamp, footstool, framedPicture, FURNITURE, kitchen, laden, lantern, logBasket, mantelThings, nightstand, ovalMirror, rug, sideTable, sofa, sparklingWater, tableLamp, throwOver, washstand, woodPile } from './chalet-furniture.ts';
import { deckChair, DECK_CHAIR_WIDE } from './chalet-deck-chair.ts';
import { type Body, type Piece, type PieceMade, placed } from './chalet-solids.ts';

const QUARTER = Math.PI / 2;
export const CHALET_ROOMS = { apart: 0.02, underRoof: 0.02, way: 0.66, lounge: { seats: 2, apart: 0.1, fromEdge: 0.03, fromEnd: 1.55, drinks: { behind: 1.45, apart: 0.11 } } } as const;

type Placing = readonly [thing: PieceMade, at: Spot, turn?: number];

export function reachOfBody({ box: { low, high }, at, turn }: Body): Box {
  const corners = [low[0], high[0]].flatMap((x) => [low[2], high[2]].map((z) => [at[0] + x * Math.cos(turn) - z * Math.sin(turn), at[1] + x * Math.sin(turn) + z * Math.cos(turn)] as const));
  return boxOf([Math.min(...corners.map(([x]) => x)), Math.max(...corners.map(([x]) => x))], [low[1], high[1]], [Math.min(...corners.map(([, z]) => z)), Math.max(...corners.map(([, z]) => z))]);
}

export const meet = (one: Box, other: Box, apart: number = CHALET_ROOMS.apart): boolean => ([0, 1, 2] as const).every((axis) => one.low[axis] < other.high[axis] - apart && other.low[axis] < one.high[axis] - apart);

export function waysIn({ plan: { room, glazing, stairs, loft, backDoor, deck } }: House): readonly Box[] {
  const wide = CHALET_ROOMS.way;
  const door = (glazing.open[0] + glazing.open[1]) / 2;
  const up: readonly [number, number] = [0.03, 1.9];
  const flight = (stairs.sides[0] + stairs.sides[1]) / 2;
  return [
    boxOf([room.front - 1.3, deck.front], up, [door - wide / 2, door + wide / 2]),
    boxOf([stairs.foot + 0.05, stairs.foot + wide], up, [flight - 0.4, flight + 0.4]),
    boxOf([room.back, room.back + 1.2], up, backDoor.sides),
    boxOf([loft.front - 1.5 - wide - 0.35, loft.front - 1.55], [loft.floor + 0.03, loft.floor + 1.9], [flight - 0.4, flight + 0.4]),
  ];
}

const isUnderRoof = ({ underAt }: House, { low, high }: Box): boolean => high[1] < underAt(Math.max(Math.abs(low[2]), Math.abs(high[2]))) + CHALET_ROOMS.underRoof;

export function arranged(house: House, standing: readonly Box[], wished: readonly Piece[]): readonly Piece[] {
  const taken: Box[] = [...standing, ...waysIn(house)];
  return wished.filter((piece) => {
    const reaches = piece.bodies.map(reachOfBody);
    const isFree = reaches.every((reach) => isUnderRoof(house, reach) && !taken.some((other) => meet(reach, other)));
    if (isFree) taken.push(...reaches);
    return isFree;
  });
}

const setTable = (at: Spot, seats: readonly number[]): readonly Placing[] => [[diningTable(seats), at], ...chairsAbout(at, seats)];

function living({ plan: { room, hearth, stairs, loft, glazing, roof } }: House): readonly Placing[] {
  const middle = (hearth.sides[0] + hearth.sides[1]) / 2;
  const seated = hearth.front + 2.85;
  const sofaZ = stairs.sides[0] - 0.02 - 0.42 - FURNITURE.sofa.deep / 2;
  const farZ = -room.half + 0.14 + FURNITURE.sofa.deep / 2;
  const chairsX = Math.min(seated + 2.15, room.front - 1.15);
  const mantel: Spot = [hearth.front + 0.1, 1.64, middle];
  const corner = room.half - 0.55;
  return [
    [rug(3.7, 2.7, 'carpet', 0.012), [seated + 0.1, 0, middle]],
    [rug(2.7, 1.8, 'kilim', 0.022), [seated + 0.1, 0, middle], 0.03],
    [coffeeTable(), [seated, 0.022, middle]],
    [laden(sofa(2.35, 3, 'linen', [[-0.78, 'redWeave'], [-0.42, 'fur'], [0.72, 'redWeave']]), [throwOver(0.62, 'fur'), [0, 0.004, 0.18]]), [seated + 0.15, 0, sofaZ], -QUARTER],
    [sofa(1.85, 2, 'velvet', [[-0.5, 'redWeave'], [0.52, 'velvet']]), [seated + 0.05, 0, farZ], QUARTER],
    [armchair('linen', 'wool'), [chairsX, 0, middle + 0.62], Math.PI - 0.14],
    [armchair('linen', 'quilt'), [chairsX, 0, middle - 0.62], Math.PI + 0.14],
    [sideTable([tableLamp(), [0, 0.555, 0]]), [seated + 1.65, 0, sofaZ - 0.05]],
    [floorLamp(), [seated - 1.3, 0, -room.half + 0.42]],
    [footstool('redWeave'), [seated + 1.4, 0, farZ + 0.1], 0.2],
    [logBasket(), [hearth.front + 0.3, 0, hearth.sides[0] - 0.38]],
    [mantelThings(hearth.sides[1] - hearth.sides[0]), mantel],
    [ovalMirror(), [hearth.front + 0.015, 2.24, middle]],
    [chandelier(roof.ridge - roof.thick - 0.5 - 4.6), [seated + 0.2, 4.6, 0]],
    ...setTable([room.front - 1.75, 0, room.half - 1.67], [0, 1, 2, 3].map((nth) => nth * QUARTER)),
    ...[-1, 1].map((side): Placing => [curtain(0.62, 2.12), [room.front - 0.24, 0, side * (glazing.bars[2] - 0.38)]]),
    [framedPicture(0.95, 0.5), [seated + 0.05, 1.42, -room.half + 0.012], QUARTER],
    [framedPicture(0.7, 0.46), [room.front - 1.75, 1.36, room.half - 0.012], -QUARTER],
    [flowerPot('petal'), [room.front - 0.55, 0, corner]],
    [flowerPot('redPetal'), [room.front - 0.55, 0, -corner]],
    [bookcase(1.5, 1.6), [loft.front + 0.9, 0, room.half - 0.26], -QUARTER],
  ];
}

function underTheLoft({ plan: { room, hearth, loft, backDoor } }: House): readonly Placing[] {
  const long = Math.min(4.1, backDoor.sides[0] - 0.25 + room.half - 0.35);
  const deep = loft.front - room.back;
  return [
    [kitchen(long), [room.back + 0.31, 0, backDoor.sides[0] - 0.22 - long / 2]],
    [bookcase(1.5, 1.55, true), [(room.back + 0.75 + hearth.back) / 2 + 0.25, 0, -room.half + 0.28], QUARTER],
    ...setTable([room.back + deep * 0.4, 0, hearth.sides[0] + 0.75], [0, 1, 3].map((nth) => nth * QUARTER)),
    [bench(1.45), [room.back + 0.24, 0, backDoor.sides[1] + 0.35 + 0.73]],
    [bookcase(2.1, 1.55), [room.back + deep * 0.52, 0, room.half - 0.26], -QUARTER],
    [armchair('leather', 'wool'), [room.back + deep * 0.36, 0, room.half - 1.35], -0.7],
    [rug(1.7, 1.2, 'kilim', 0.016), [room.back + deep * 0.46, 0, room.half - 1.55], 0.05],
    [sideTable([tableLamp(FURNITURE.lampPower.bedside, 0.8), [0, 0.555, 0]]), [room.back + deep * 0.52 + 0.45, 0, room.half - 0.75]],
  ];
}

function upstairs({ plan: { room, loft, hearth } }: House): readonly Placing[] {
  const y = loft.floor;
  const { long, wide } = FURNITURE.bed;
  const bedX = room.back + long / 2 + 0.05;
  return [
    [rug(3, 2.7, 'carpet', 0.014), [bedX + 0.35, y, 0]],
    [bed(), [bedX, y + 0.014, 0]],
    ...[-1, 1].map((side): Placing => [nightstand(), [room.back + 0.25, y, side * (wide / 2 + 0.3)]]),
    [chest(), [bedX + long / 2 + 0.34, y, 0]],
    [washstand(), [room.back + 1.8, y, -loft.half + 0.28], QUARTER],
    [bookcase(1.3, 0.92), [room.back + 1.5, y, loft.half - 0.22], -QUARTER],
    [armchair('velvet', 'fur'), [hearth.back - 0.75, y, -loft.half + 1.15], 0.9],
  ];
}

const abreast = ([x, y, edge]: Spot, wide: number, count: number, apart: number): readonly Spot[] => Array.from({ length: count }, (_, nth): Spot => [x, y, edge + wide / 2 + nth * (wide + apart)]);

function outdoors({ groundAt, plan: { room, deck, jetty } }: House): readonly Placing[] {
  const { lounge } = CHALET_ROOMS;
  const end = deck.front + jetty.long;
  const between = jetty.sides[0] + lounge.fromEdge + DECK_CHAIR_WIDE + lounge.apart / 2;
  const drinks = [-1, 1].map((side) => [sparklingWater(), [0, 0.555, side * lounge.drinks.apart] as Spot] as const);
  const walk = Array.from({ length: 3 }, (_, nth) => deck.front + 1.6 + nth * 2.1);
  return [
    ...abreast([end - lounge.fromEnd, deck.top, jetty.sides[0] + lounge.fromEdge], DECK_CHAIR_WIDE, lounge.seats, lounge.apart).map((at): Placing => [deckChair(), at]),
    [sideTable(...drinks), [end - lounge.fromEnd - lounge.drinks.behind, deck.top, between]],
    ...[-1, 1].map((side): Placing => [flowerPot('redPetal'), [room.front + 0.65, deck.top, side * (deck.half - 0.45)]]),
    [woodPile(1.3, 1), [room.front + 0.42, deck.top, -room.half + 0.65]],
    ...[-1, 1].map((side): Placing => [lantern(0.5), [deck.front - 0.18, deck.top, side * (deck.steps[1] + 0.25)]]),
    ...walk.map((x): Placing => [lantern(0.7), [x, groundAt(x, -deck.steps[1] - 0.6), -deck.steps[1] - 0.6]]),
  ];
}

export function chaletRooms(house: House, shell: readonly Piece[]): readonly Piece[] {
  const standing = shell.flatMap(({ bodies }) => bodies.map(reachOfBody));
  const wished = [living, underTheLoft, upstairs, outdoors].flatMap((room) => room(house)).map(([thing, at, turn]) => placed(thing, at, turn));
  return arranged(house, standing, wished);
}
