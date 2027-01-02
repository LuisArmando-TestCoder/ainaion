/** @central The one list of places to sit and to lie. Any part of the world that has seats or beds has them here as `RestingPlace`s: the point on the floor beneath the middle, the way one looks from it, how high its top is, half its length across, half its depth, and how far one leans back. A place lower than `RESTS.lowSeat` is a cushion or a flat stone, where one kneels and sits on the heels, as in a Japanese hall. A bed looks from the pillow to the feet and has a lane for each sleeper. Nobody writes such a list by hand: a piece declares what it accepts (mappings/levels), and `restsIn` finds every seat and bed among the pieces of a house wherever it stands. Where the floor is bent, as in the caves, `restsInBent` asks for the frame at each place. */
import { type Accepting, PERSON, SOFTNESS, type Spot } from '../mappings/levels/index.ts';
import { add, normalize, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { BuiltFrame } from './bridges/bridge-ground.ts';
import { fromShrine, SHRINE } from './shrine.ts';
import { seatsOf, TEMPLE, type Temple, templePlace } from './temple.ts';

export interface RestingPlace {
  readonly at: Vec3;
  readonly faces: Vec3;
  readonly tall: number;
  readonly half: number;
  readonly deep: number;
  readonly isOpenBehind: boolean;
  readonly leans?: number;
  readonly gives: number;
  readonly lanes?: number;
}

export const RESTS = { lowSeat: 0.3 } as const;

export const isLowSeat = ({ tall }: Pick<RestingPlace, 'tall'>): boolean => tall < RESTS.lowSeat;

const facing = (at: Vec3, way: Vec3): Vec3 => normalize(tangentPart(way, normalize(at)));

export function templeRests(temple: Temple): readonly RestingPlace[] {
  const { shrine, ahead, aside } = temple;
  const { bench, benches, cushion, cushions, gallery } = SHRINE;
  const outside = seatsOf(temple).map(({ at: [x, z], low, faces, isOpenBehind = true }): RestingPlace => {
    const at = templePlace(temple, [x, low, z]);
    return { at, faces: facing(at, add(scale(ahead, faces[0]), scale(aside, faces[1]))), tall: TEMPLE.bench.tall, half: TEMPLE.bench.half, deep: TEMPLE.bench.deep, isOpenBehind, gives: SOFTNESS.hard };
  });
  const inside = benches.map(([front, side]): RestingPlace => {
    const at = fromShrine(shrine, [front, 0, side]);
    return { at, faces: facing(at, scale(shrine.side, -Math.sign(side))), tall: bench.tall + bench.pad, half: bench.half, deep: bench.deep, isOpenBehind: false, gives: SOFTNESS.padded };
  });
  const onCushion = (front: number, level: number, side: number): RestingPlace => {
    const at = fromShrine(shrine, [front, level, side]);
    return { at, faces: facing(at, scale(shrine.front, -1)), tall: cushion.tall, half: 0, deep: cushion.reach, isOpenBehind: true, gives: SOFTNESS.soft };
  };
  return [
    ...outside,
    ...inside,
    ...cushions.hall.map(([front, side]) => onCushion(front, 0, side)),
    ...cushions.gallery.map(([front, side]) => onCushion(front, gallery.level, side)),
  ];
}

export function restsIn({ foot, up, ahead, aside }: BuiltFrame, accepting: readonly Accepting[]): readonly RestingPlace[] {
  return accepting.flatMap(({ takes, how, where: { at: [x, y, z], tall, turn, half, deep }, limits }): readonly RestingPlace[] => {
    if (takes !== PERSON || how.does === 'stands') return [];
    const at = add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));
    const faces = facing(at, add(scale(ahead, Math.cos(turn)), scale(aside, Math.sin(turn))));
    const lanes = how.does === 'lies' ? { lanes: limits.most } : {};
    return [{ at, faces, tall, half, deep, isOpenBehind: true, gives: how.gives ?? SOFTNESS.hard, leans: how.does === 'sits' ? how.leans ?? 0 : 0, ...lanes }];
  });
}

export const restsInBent = (frameAt: (at: Spot) => BuiltFrame, accepting: readonly Accepting[]): readonly RestingPlace[] => accepting.flatMap((each) => restsIn(frameAt(each.where.at), [{ ...each, where: { ...each.where, at: [0, 0, 0] } }]));

export const restingPlacesOf = (temple: Temple | undefined): readonly RestingPlace[] => (temple ? templeRests(temple) : []);
