/** @central What a hotel is told about the way it looks: a style, with the wear and the furniture of its hall, the dyes of its storeys, and its rooms, each one of its kind. A room is written against its own walls: ahead runs from the wall of its window to the wall of its door, aside from its middle, so it can be placed anywhere, and turned or mirrored, without a change here. The short words here hang and lay the same few things in every room. */
import type { Reach, RoomWish } from '../burrow/index.ts';
import type { Colour, Wear } from './hotel-paints.ts';
import { carpetOf, chandelier, type Furnished, type Furnishing, lantern, type Room, standing } from './hotel-pieces.ts';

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
export const carpet = ({ place }: Room, ahead: Reach, aside: Reach): Furnishing => ({ blocks: [carpetOf(place, ahead, aside)] });
export const hung = ({ spot, tall }: Room, ahead: number, up: number, aside: number, power: number): Furnished => lantern(spot(ahead, up, aside), tall - up, power);
export const crown = ({ spot, tall }: Room, ahead: number, up: number, aside: number, wide: number, power: number): Furnished => chandelier(spot(ahead, up, aside), wide, tall - up, power);
