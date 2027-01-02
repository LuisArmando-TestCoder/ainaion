/** @central What stands in a room whose floor bends with the globe (root-space.ts, cave-space.ts), for hands, feet and limp bodies. The thing itself is laid in the straight measure of the room; here a place of the world is brought there, and since the bending stretches a metre by a few hundredths, every answer is shortened by as much. */
import { createFooting, type Footing, type LayeredBody } from '../mappings/collision/index.ts';
import type { Vec3 } from '../math/vec3.ts';
import type { StoneFlesh } from './felt-walls.ts';

export const ROOM_FLESH = { bends: 0.95 } as const;

export interface RoomFlesh extends StoneFlesh, Footing {
  readonly take: (standing: LayeredBody) => void;
}

const EVERYWHERE = { middle: [0, 0, 0], reach: Infinity } as const;

export function createRoomFlesh({ localOf }: { readonly localOf: (world: Vec3) => Vec3 }): RoomFlesh {
  const { bends } = ROOM_FLESH;
  let body: LayeredBody = { ...EVERYWHERE, outside: () => Infinity };
  return {
    outside: (at, within) => body.outside(at, within),
    topOver: createFooting(() => body).topOver,
    take: (standing) => {
      body = { ...EVERYWHERE, outside: (at, within) => standing.outside(localOf(at), within / bends) * bends };
    },
  };
}
