/** @central What a rigid body is made of. A shape is a list of parts, and there are two kinds: something round, a ball or a capsule, and a box. A hollow thing such as a hull is several boxes, so what lies in it or under it has room. `weighed` finds the middle of the weight of a shape and how hard it is to turn, and `feelersOf` the points by which it feels the land. */
import { rotateByQuaternion, type Quaternion } from '../../math/dual-quaternion.ts';
import { joined, NO_TURN } from '../../math/quaternion.ts';
import { add, distanceBetween, dot, length, mix, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { even, NO_TENSOR, outer, summed, type Tensor, turnedTensor } from './tensor.ts';

export const FEELERS = { apart: 1.1 } as const;

export interface RoundPart {
  readonly kind: 'round';
  readonly from: Vec3;
  readonly to: Vec3;
  readonly radius: number;
}

export interface BoxPart {
  readonly kind: 'box';
  readonly at: Vec3;
  readonly turn: Quaternion;
  readonly half: Vec3;
}

export type Part = RoundPart | BoxPart;

export interface Weighed {
  readonly middle: Vec3;
  readonly tensor: Tensor;
}

export interface Feeler {
  readonly at: Vec3;
  readonly radius: number;
}

export const capsule = (from: Vec3, to: Vec3, radius: number): RoundPart => ({ kind: 'round', from, to, radius });
export const ball = (at: Vec3, radius: number): RoundPart => capsule(at, at, radius);
export const box = (half: Vec3, at: Vec3 = [0, 0, 0], turn: Quaternion = NO_TURN): BoxPart => ({ kind: 'box', at, turn, half });

export const middleOf = (part: Part): Vec3 => (part.kind === 'box' ? part.at : mix(part.from, part.to, 0.5));

const roundVolumes = ({ from, to, radius }: RoundPart): readonly [tube: number, ends: number] => [Math.PI * radius ** 2 * distanceBetween(from, to), (4 / 3) * Math.PI * radius ** 3];

function volumeOf(part: Part): number {
  if (part.kind === 'box') return 8 * part.half[0] * part.half[1] * part.half[2];
  const [tube, ends] = roundVolumes(part);
  return tube + ends;
}

function boxTensor({ half: [a, b, c], turn }: BoxPart, kilograms: number): Tensor {
  const third = kilograms / 3;
  return turnedTensor([third * (b * b + c * c), third * (a * a + c * c), third * (a * a + b * b), 0, 0, 0], turn);
}

function roundTensor(part: RoundPart, kilograms: number): Tensor {
  const { from, to, radius } = part;
  const [tubeVolume, endsVolume] = roundVolumes(part);
  const tube = (kilograms * tubeVolume) / (tubeVolume + endsVolume);
  const [ends, long, wide] = [kilograms - tube, distanceBetween(from, to), radius ** 2];
  const along = tube * (wide / 2) + ends * 0.4 * wide;
  const across = tube * (long ** 2 / 12 + wide / 4) + ends * (0.4 * wide + long ** 2 / 4 + (3 * long * radius) / 8);
  return long === 0 ? even(across) : summed(even(across), outer(normalize(sub(to, from)), along - across));
}

const tensorOf = (part: Part, kilograms: number): Tensor => (part.kind === 'box' ? boxTensor(part, kilograms) : roundTensor(part, kilograms));

export function weighed(parts: readonly Part[], kilograms: number): Weighed {
  const whole = parts.reduce((sum, part) => sum + volumeOf(part), 0);
  const shares = parts.map((part) => (kilograms * volumeOf(part)) / whole);
  const middle = parts.reduce<Vec3>((sum, part, index) => add(sum, scale(middleOf(part), shares[index]! / kilograms)), [0, 0, 0]);
  const tensor = parts.reduce((sum, part, index) => {
    const away = sub(middleOf(part), middle);
    return summed(sum, summed(tensorOf(part, shares[index]!), summed(even(shares[index]! * dot(away, away)), outer(away, -shares[index]!))));
  }, NO_TENSOR);
  return { middle, tensor };
}

export const movedPart = (part: Part, by: Vec3): Part => (part.kind === 'box' ? { ...part, at: add(part.at, by) } : { ...part, from: add(part.from, by), to: add(part.to, by) });

export function placedPart(part: Part, at: Vec3, turn: Quaternion): Part {
  const placed = (point: Vec3): Vec3 => add(at, rotateByQuaternion(turn, point));
  return part.kind === 'box' ? { ...part, at: placed(part.at), turn: joined(turn, part.turn) } : { ...part, from: placed(part.from), to: placed(part.to) };
}

export const reachOf = (part: Part): number => (part.kind === 'box' ? length(part.half) : distanceBetween(part.from, part.to) / 2 + part.radius);
export const farthestIn = (part: Part): number => length(middleOf(part)) + reachOf(part);

const spread = (long: number): readonly number[] => {
  const steps = Math.max(1, Math.ceil(long / FEELERS.apart));
  return Array.from({ length: steps + 1 }, (_, step) => step / steps);
};

function boxFeelers({ at, turn, half }: BoxPart): readonly Feeler[] {
  const [across, up, along] = half.map((each) => spread(2 * each).map((share) => (2 * share - 1) * each)) as [number[], number[], number[]];
  const isOutside = (point: Vec3): boolean => point.some((value, axis) => Math.abs(value) === half[axis]);
  return across.flatMap((x) => up.flatMap((y) => along.map((z): Vec3 => [x, y, z]))).filter(isOutside).map((point) => ({ at: add(at, rotateByQuaternion(turn, point)), radius: 0 }));
}

function roundFeelers({ from, to, radius }: RoundPart): readonly Feeler[] {
  const long = distanceBetween(from, to);
  return (long === 0 ? [0] : spread(long)).map((share) => ({ at: mix(from, to, share), radius }));
}

export const feelersOf = (parts: readonly Part[]): readonly Feeler[] => parts.flatMap((part) => (part.kind === 'box' ? boxFeelers(part) : roundFeelers(part)));
