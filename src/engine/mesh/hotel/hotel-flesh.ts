/** @central A hotel as hands meet it. A wall and every block of furniture wear on their seen sides what is drawn there: panels, mouldings, stones, books, the swell of a cushion; what is turned, bent, struck or flat has the body of the shape it is drawn from. Water, leaves and cloth that hangs give way to a hand and have no body, and small things that can be taken up are no part of the room. */
import { blockOf, boulderOf, facedOf, type LayeredBody, movedBy, raisedOf, remembered, rodOf, type SeenSide, slabOf, together, turnedOf } from '../../mappings/collision/index.ts';
import { add, type Vec3 } from '../../math/vec3.ts';
import { type Block, type Doorway, grown, type Handrail, OUTSIDE, type Stone } from '../../world/burrow/index.ts';
import { type Hotel, type HotelFinish, type Solid, type Turned } from '../../world/hotel/index.ts';
import { type Axis, type Emit, type Face, facesSeen } from './hotel-corners.ts';
import { HOTEL_JOINERY } from './hotel-joinery.ts';
import { airOf, archOver, barsIn, blockFaces, doorwaysOf, dressingOf, stoneFaces, thingsIn } from './hotel-mesh.ts';

export const HOTEL_FLESH = { mostRelief: 0.2, casing: 0.17 } as const;

export const HOTEL_YIELDS: ReadonlySet<string> = new Set<HotelFinish>(['water', 'leaf']);
const isFirm = ({ paint }: { readonly paint: HotelFinish }): boolean => !HOTEL_YIELDS.has(paint);
const axisOf = (normal: Vec3): Axis => normal.findIndex((each) => Math.abs(each) > 0.5) as Axis;

const sideOf = ({ normal }: Face): SeenSide => {
  const axis = axisOf(normal);
  return { axis, sign: normal[axis] > 0 ? 1 : -1 };
};

const drawnBody = (air: Block, box: Block, lay: (emit: Emit) => void): LayeredBody => facedOf({ box, sides: facesSeen(air, box).map(sideOf), most: HOTEL_FLESH.mostRelief, lay });

const turnedBody = ({ at, outline }: Turned): LayeredBody => movedBy(turnedOf(outline), at);

const handrailBodies = ({ from, to, stands }: Handrail): readonly LayeredBody[] => {
  const { girth, newel } = HOTEL_JOINERY.rail;
  return [rodOf({ points: [from, to], girths: [girth, girth] }), ...[from, to].map((end) => rodOf({ points: [add(end, [0, -stands, 0]), end], girths: [newel, newel] }))];
};

function archBody(hotel: Hotel, name: string, doorway: Doorway): LayeredBody {
  const { through: axis } = doorway;
  const box = grown(doorway, HOTEL_FLESH.casing);
  const spanned = (end: 'low' | 'high'): Vec3 => box[end].map((each, other) => (other === axis ? doorway[end][axis] : each)) as unknown as Vec3;
  return facedOf({ box: { low: spanned('low'), high: spanned('high') }, sides: [{ axis, sign: name === doorway.from ? -1 : 1 }], most: HOTEL_FLESH.mostRelief, lay: (take) => archOver(hotel, doorway, name, take) });
}

function roomBodies(hotel: Hotel, name: string): readonly LayeredBody[] {
  const [air, dressing] = [airOf(hotel, name), dressingOf(hotel, name, 'near')];
  const stones: readonly (Stone | Solid)[] = name === OUTSIDE ? hotel.front.built : hotel.stone.ofCell.get(name)!;
  const { blocks, turned, raised, rocks, rods, plates } = thingsIn(hotel, name);
  return [
    ...stones.map((stone) => drawnBody(air, stone, (emit) => stoneFaces(hotel, name, dressing, stone, emit))),
    ...(hotel.stone.handrails.get(name) ?? []).flatMap(handrailBodies),
    ...doorwaysOf(hotel, name).flatMap((doorway) => [archBody(hotel, name, doorway), ...barsIn(doorway).map((bar) => blockOf(bar))]),
    ...blocks.filter(isFirm).map((solid) => drawnBody(air, solid, (emit) => blockFaces(air, solid, dressing, emit))),
    ...turned.filter(isFirm).map(turnedBody),
    ...raised.map(raisedOf),
    ...rocks.map(boulderOf),
    ...rods.filter(isFirm).map(rodOf),
    ...plates.map(slabOf),
  ];
}

export function hotelFlesh(hotel: Hotel): LayeredBody {
  const names = [OUTSIDE, ...hotel.cells.map(({ name }) => name)];
  return remembered(together([...names.flatMap((name) => roomBodies(hotel, name)), ...[...hotel.stone.ofDoorway.values()].flat().map((stone) => blockOf(stone))]));
}
