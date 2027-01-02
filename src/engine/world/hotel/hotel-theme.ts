/** @central What a hotel is told about the way it looks: a style, with the wear and the furniture of its hall, the dyes of its storeys, and its rooms, each one of its kind. A room is written against its own walls: ahead runs from the wall of its window to the wall of its door, aside from its middle, so it can be placed anywhere, and turned or mirrored, without a change here. The short words here hang and lay the same few things in every room. */
import { around, type Reach, type RoomWish } from '../burrow/index.ts';
import type { Colour, HotelPaint, Wear } from './hotel-paints.ts';
import { carpetOf, chandelier, type Furnished, type Furnishing, lantern, type Placed, type Room, standing } from './hotel-pieces.ts';
import { facing, type Looks, sitsOn } from './hotel-uses.ts';

export interface Theme {
  readonly name: string;
  readonly room: Omit<RoomWish, 'name'>;
  readonly wear: Wear;
  readonly furnish: (room: Room) => readonly Furnishing[];
}

export interface HotelStyle {
  readonly hall: Pick<Theme, 'wear' | 'furnish'>;
  readonly storeys: readonly { readonly silk: Colour; readonly cloth: Colour; readonly pattern: Wear['pattern'] }[];
  readonly passages: Omit<Wear, 'silk' | 'cloth' | 'pattern'>;
  readonly rooms: readonly Theme[];
}

export const OFF = 0.03;
export const thing = (name: string, ...blocks: Furnished['blocks']): Furnished => standing(name, { blocks });
export const taking = (piece: Furnished, ...accepts: Furnished['accepts']): Furnished => ({ ...piece, accepts: [...piece.accepts, ...accepts] });
export const cushion = (place: Placed, ahead: number, aside: number, [wide, tall]: readonly [number, number], looks: Looks, paint: HotelPaint): Furnished => {
  const own = facing(place, ahead, aside, looks);
  return taking(thing('cushion', own(around(0, wide), [0, tall], around(0, wide), paint, 'soft')), sitsOn(own, { ahead: around(0, wide), aside: around(0, wide), tall, on: 'soft' }));
};
export const carpet = ({ place }: Room, ahead: Reach, aside: Reach): Furnishing => ({ blocks: [carpetOf(place, ahead, aside)] });
export const hung = ({ spot, tall }: Room, ahead: number, up: number, aside: number, power: number): Furnished => lantern(spot(ahead, up, aside), tall - up, power);
export const crown = ({ spot, tall }: Room, ahead: number, up: number, aside: number, wide: number, power: number): Furnished => chandelier(spot(ahead, up, aside), wide, tall - up, power);
