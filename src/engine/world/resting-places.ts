/** @central The one list of places to sit. Any part of the world that has seats declares them as `RestingPlace`s: the point on the floor beneath the middle of the seat, the way one looks from it, how high its top is, half its length along, half its depth, and whether there is room to walk round it from behind. A place lower than `RESTS.lowSeat` is a cushion or a flat stone, where one kneels and sits on the heels, as in a Japanese hall. `restingPlacesOf` gathers the temple's; caves, gardens and later places join by adding theirs to the array given to `createSeating`. */
import { add, normalize, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import { fromShrine, SHRINE } from './shrine.ts';
import { seatsOf, TEMPLE, type Temple, templePlace } from './temple.ts';

export interface RestingPlace {
  readonly at: Vec3;
  readonly faces: Vec3;
  readonly tall: number;
  readonly half: number;
  readonly deep: number;
  readonly isOpenBehind: boolean;
}

export const RESTS = { lowSeat: 0.3 } as const;

export const isLowSeat = ({ tall }: Pick<RestingPlace, 'tall'>): boolean => tall < RESTS.lowSeat;

const facing = (at: Vec3, way: Vec3): Vec3 => normalize(tangentPart(way, normalize(at)));

export function templeRests(temple: Temple): readonly RestingPlace[] {
  const { shrine, ahead, aside } = temple;
  const { bench, benches, cushion, cushions, gallery } = SHRINE;
  const outside = seatsOf(temple).map(({ at: [x, z], low, faces, isOpenBehind = true }): RestingPlace => {
    const at = templePlace(temple, [x, low, z]);
    return { at, faces: facing(at, add(scale(ahead, faces[0]), scale(aside, faces[1]))), tall: TEMPLE.bench.tall, half: TEMPLE.bench.half, deep: TEMPLE.bench.deep, isOpenBehind };
  });
  const inside = benches.map(([front, side]): RestingPlace => {
    const at = fromShrine(shrine, [front, 0, side]);
    return { at, faces: facing(at, scale(shrine.side, -Math.sign(side))), tall: bench.tall + bench.pad, half: bench.half, deep: bench.deep, isOpenBehind: false };
  });
  const onCushion = (front: number, level: number, side: number): RestingPlace => {
    const at = fromShrine(shrine, [front, level, side]);
    return { at, faces: facing(at, scale(shrine.front, -1)), tall: cushion.tall, half: 0, deep: cushion.reach, isOpenBehind: true };
  };
  return [
    ...outside,
    ...inside,
    ...cushions.hall.map(([front, side]) => onCushion(front, 0, side)),
    ...cushions.gallery.map(([front, side]) => onCushion(front, gallery.level, side)),
  ];
}

export const restingPlacesOf = (temple: Temple | undefined): readonly RestingPlace[] => (temple ? templeRests(temple) : []);
