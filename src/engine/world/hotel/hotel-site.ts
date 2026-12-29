/** @central Where the hotel stands in the world, and how the feet, the head and the camera meet it: its frame on the ball of the roots, and its walls, floors and stairs as the same kind of ground the great bridges are. */
import { add, cross, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { type BuiltFrame, framedGround, type FramedGround, type Part, prism, rectangle } from '../bridges/index.ts';
import type { RootSpace } from '../roots/root-space.ts';
import { FRONT_FURNISHED } from './hotel-front.ts';
import { HOTEL_FURNITURE } from './hotel-furniture.ts';
import { HOTEL, type HotelSpot } from './hotel-measures.ts';
import { HOTEL_SHELL, type Solid } from './hotel-shell.ts';

export const HOTEL_SOLIDS: readonly Solid[] = [...HOTEL_SHELL, ...[FRONT_FURNISHED, ...HOTEL_FURNITURE.values()].flatMap(({ blocks, bodies }): readonly Solid[] => [...blocks, ...bodies])].filter(({ isSoft }) => !isSoft);

const partOf = ({ low, high }: Solid): Part => prism({ at: [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2], plan: rectangle((high[0] - low[0]) / 2, (high[2] - low[2]) / 2), tall: high[1] - low[1], stone: 'ashlar', seen: 'whole' });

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

export const hotelGround = (space: RootSpace): FramedGround => framedGround([{ ...hotelFrame(space), parts: HOTEL_SOLIDS.map(partOf), reach: HOTEL.reach }]);
