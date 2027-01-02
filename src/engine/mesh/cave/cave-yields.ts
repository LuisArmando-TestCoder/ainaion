/** @central Where the rock of the first caves keeps its measure and where it may give way to its layered shape. Words are laid on the very triangles of the wall, crystals and plants have their feet in it, a newt walks on the height of its own corner of it, a room was furnished along it, and the door must meet the rift it opens to; everywhere else the beds of the limestone stand out. */
import { givesWay, metresToNearest } from '../../math/gives-way.ts';
import { LANTERN_ROOM } from '../../world/cave/lantern-room.ts';
import type { Spot } from '../../world/cave/cave-plan.ts';

export const CAVE_YIELDS = { door: [5, 12], words: { within: [1.6, 3.2], cell: 3.2 }, rooms: { within: [LANTERN_ROOM.reach, LANTERN_ROOM.reach + 3], cell: LANTERN_ROOM.reach + 3 }, dens: { within: [5.2, 7], cell: 7 }, plants: { within: [0.3, 1.1], cell: 1.1 } } as const;

interface Standing {
  readonly at: Spot;
}

const Y = CAVE_YIELDS;
const placesOf = (things: readonly Standing[]): readonly Spot[] => things.map(({ at }) => at);

export const caveYields = ({ words, plants, dens, rooms }: Readonly<Record<'words' | 'plants' | 'dens' | 'rooms', readonly Standing[]>>): ((at: Spot) => number) => givesWay([
  { metresTo: ([, , z]) => z, within: Y.door },
  { metresTo: metresToNearest(placesOf(words), Y.words.cell), within: Y.words.within },
  { metresTo: metresToNearest(placesOf(rooms), Y.rooms.cell), within: Y.rooms.within },
  { metresTo: metresToNearest(placesOf(dens), Y.dens.cell), within: Y.dens.within },
  { metresTo: metresToNearest(placesOf(plants), Y.plants.cell), within: Y.plants.within },
]);
