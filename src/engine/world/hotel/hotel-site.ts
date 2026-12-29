/** @central Where the hotel stands in the world, and how the feet, the head and the camera meet it: its frame on the ball of the roots, its walls, floors and stairs as the same kind of ground the great bridges are, and the air of its cells, in which the rock round it does not count. */
import { add, cross, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { type BuiltFrame, framedGround, type FramedGround, type Part, prism, rectangle } from '../bridges/index.ts';
import { ballRound, boundsOf, type Block, grown, inBlock, middleOf, type Stone, stoneOf } from '../burrow/index.ts';
import type { RootSpace } from '../roots/root-space.ts';
import { FRONT_FURNISHED, HOTEL_FRONT } from './hotel-front.ts';
import { HOTEL_FURNITURE } from './hotel-furniture.ts';
import { HOTEL, HOTEL_RECIPE, HOTEL_STAIRS, type HotelSpot } from './hotel-measures.ts';
import { HOTEL_BURROW, HOTEL_CELLS, HOTEL_DOORWAYS } from './hotel-plan.ts';

export const HOTEL_STONE = stoneOf(HOTEL_BURROW, HOTEL_RECIPE, HOTEL_STAIRS);
export const HOTEL_BALL = ballRound([...HOTEL_CELLS.map((cell) => grown(cell, HOTEL_RECIPE.wall)), ...HOTEL_FRONT]);
export const HOTEL_WALLS: readonly Stone[] = [...HOTEL_STONE.ofCell.values(), ...HOTEL_STONE.ofDoorway.values()].flat().filter(({ isSoft }) => !isSoft);

const PASSAGES: readonly Block[] = [...HOTEL_CELLS, ...HOTEL_DOORWAYS.filter(({ closes }) => closes !== 'glass')];
const BODIES: readonly Block[] = [HOTEL_FRONT, ...[FRONT_FURNISHED, ...HOTEL_FURNITURE.values()].flatMap(({ blocks, bodies }) => [blocks.filter(({ isSoft }) => !isSoft), bodies])].flat();
export const HOTEL_SOLIDS: readonly Block[] = [...HOTEL_WALLS, ...BODIES];

const partOf = (solid: Block): Part => prism({ at: [middleOf(solid, 0), solid.low[1], middleOf(solid, 2)], plan: rectangle((solid.high[0] - solid.low[0]) / 2, (solid.high[2] - solid.low[2]) / 2), tall: solid.high[1] - solid.low[1], stone: 'ashlar', seen: 'whole' });

export function hotelFrame({ worldOf, across, inward }: Pick<RootSpace, 'worldOf' | 'across' | 'inward'>): BuiltFrame {
  const foot = worldOf(HOTEL.sill);
  const up = normalize(foot);
  const ahead = normalize(tangentPart(scale(across, -1), up));
  const beside = cross(up, ahead);
  return { foot, up, ahead, aside: dot(beside, inward) < 0 ? scale(beside, -1) : beside };
}

export const spotInHotel = ({ foot, ahead, up, aside }: BuiltFrame, world: Vec3): HotelSpot => {
  const away = sub(world, foot);
  return [dot(away, ahead), dot(away, up), dot(away, aside)];
};

export const worldOfHotel = ({ foot, ahead, up, aside }: BuiltFrame, spot: HotelSpot): Vec3 => add(foot, add(scale(ahead, spot[0]), add(scale(up, spot[1]), scale(aside, spot[2]))));

const HEAD_ROOM = 0.05;
const WHOLE = boundsOf(PASSAGES);
export const isInHotel = (spot: HotelSpot): boolean => inBlock(WHOLE, spot, HEAD_ROOM) && PASSAGES.some((passage) => inBlock(passage, spot, HEAD_ROOM));

export const hotelGround = (space: RootSpace): FramedGround => {
  const frame = hotelFrame(space);
  const reach = Math.hypot(...HOTEL_BALL.centre) + HOTEL_BALL.radius;
  return framedGround([{ ...frame, parts: HOTEL_SOLIDS.map(partOf), reach, isHollow: isInHotel }]);
};
