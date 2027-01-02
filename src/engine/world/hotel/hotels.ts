/** @central The hotels, whole: each with its stone, its front, its furniture and the ball round it, where it stands in the world, and how the feet, the head and the camera meet it: by its frame on the ball of the roots, its walls, floors and stairs as the same kind of ground the great bridges are, and the air of its cells, in which the rock round it does not count. */
import { cross, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import type { LayeredBody } from '../../mappings/collision/index.ts';
import { type Flame, kindledAt } from '../../mappings/fire/index.ts';
import { type BuiltFrame, framedGround, type FramedGround, type Part, prism, rectangle, worldOfFrame } from '../bridges/index.ts';
import { type Ball, ballRound, type Block, type BurrowStone, type Cell, grown, holderOf, middleOf, type Stone, stoneOf } from '../burrow/index.ts';
import type { LaidPlace } from '../laid-things.ts';
import { type RestingPlace, restsIn } from '../resting-places.ts';
import type { Spot } from '../roots/root-plan.ts';
import type { RootSpace } from '../roots/root-space.ts';
import { frontOf, type HotelFront } from './hotel-front.ts';
import { furnitureOf, MOST_SHADES, wearOf } from './hotel-furniture.ts';
import { laidInRooms } from './hotel-laid.ts';
import { HOTEL_STAIRS, type HotelSpot } from './hotel-measures.ts';
import type { Wear } from './hotel-paints.ts';
import type { Furnished } from './hotel-pieces.ts';
import { HOTEL_PLANS, type HotelPlan } from './hotel-plan.ts';

export interface Hotel extends HotelPlan {
  readonly stone: BurrowStone;
  readonly walls: readonly Stone[];
  readonly solids: readonly Block[];
  readonly ball: Ball;
  readonly front: HotelFront;
  readonly furniture: ReadonlyMap<string, Furnished>;
  readonly wearOf: (cell: Cell) => Wear;
  readonly shadesOf: (cell: Cell) => readonly Block[];
  readonly holds: (spot: HotelSpot) => boolean;
  readonly frameIn: (space: Pick<RootSpace, 'worldOf' | 'across' | 'inward'>) => BuiltFrame;
}

const HEAD_ROOM = 0.05;

function hotelOf(plan: HotelPlan): Hotel {
  const { cells, doorways, recipe, site: { side, sill } } = plan;
  const stone = stoneOf(plan, recipe, HOTEL_STAIRS);
  const walls = [...stone.ofCell.values(), ...stone.ofDoorway.values()].flat().filter(({ isSoft }) => !isSoft);
  const front = frontOf(plan);
  const furniture = furnitureOf(plan);
  const bodies = [front.furnished, ...furniture.values()].flatMap(({ blocks, bodies: own }) => [...blocks.filter(({ isSoft }) => !isSoft), ...own]);
  return {
    ...plan,
    stone,
    walls,
    solids: [...walls, ...front.built, ...bodies],
    ball: ballRound([...cells.map((cell) => grown(cell, recipe.wall)), ...walls, ...front.built, ...front.furnished.bodies]),
    front,
    furniture,
    wearOf: (cell) => wearOf(plan, cell),
    shadesOf: ({ name }) => furniture.get(name)!.blocks.filter(({ shades }) => shades).slice(0, MOST_SHADES),
    holds: holderOf([...cells, ...doorways.filter(({ closes }) => closes !== 'glass')], HEAD_ROOM),
    frameIn: ({ worldOf, across, inward }) => {
      const foot = worldOf(sill);
      const up = normalize(foot);
      const ahead = normalize(tangentPart(scale(across, side), up));
      const beside = cross(up, ahead);
      return { foot, up, ahead, aside: dot(beside, inward) * side < 0 ? beside : scale(beside, -1) };
    },
  };
}

export const HOTELS: readonly Hotel[] = HOTEL_PLANS.map(hotelOf);

export const isInHotel = (spot: Spot): boolean => HOTELS.some(({ holds, inHotel }) => holds(inHotel(spot)));

const partOf = (solid: Block): Part => prism({ at: [middleOf(solid, 0), solid.low[1], middleOf(solid, 2)], plan: rectangle((solid.high[0] - solid.low[0]) / 2, (solid.high[2] - solid.low[2]) / 2), tall: solid.high[1] - solid.low[1], stone: 'ashlar', seen: 'whole' });

export const spotInHotel = ({ foot, ahead, up, aside }: BuiltFrame, world: Vec3): HotelSpot => {
  const away = sub(world, foot);
  return [dot(away, ahead), dot(away, up), dot(away, aside)];
};

export const worldOfHotel = worldOfFrame;

export const hotelFires = (space: RootSpace): readonly Flame[] => HOTELS.flatMap(({ front, furniture, frameIn }) => {
  const frame = frameIn(space);
  return [front.furnished, ...furniture.values()].flatMap(({ flames }) => flames.map((flame) => kindledAt(flame, (spot) => worldOfFrame(frame, spot))));
});

export const hotelRests = (space: RootSpace): readonly RestingPlace[] => HOTELS.flatMap(({ furniture, frameIn }) => restsIn(frameIn(space), [...furniture.values()].flatMap(({ accepts }) => accepts)));

const reachOf = ({ ball }: Hotel): number => Math.hypot(...ball.centre) + ball.radius;

export const hotelsLaid = (space: RootSpace): readonly LaidPlace[] => HOTELS.map((hotel) => ({ frame: hotel.frameIn(space), reach: reachOf(hotel), ...laidInRooms(hotel.furniture) }));

export const hotelGround = (space: RootSpace, bodyOf: (hotel: Hotel) => LayeredBody): FramedGround => framedGround(HOTELS.map((hotel) => ({
  ...hotel.frameIn(space),
  parts: hotel.solids.map(partOf),
  reach: reachOf(hotel),
  body: bodyOf(hotel),
  isHollow: hotel.holds,
})));
