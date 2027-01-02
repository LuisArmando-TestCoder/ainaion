/** @central Places picked by area on a drawn mesh, for the checks that hold what hands meet against what eyes see. A place that is missed but lies inside something else, or so deep in a gap that no finger gets in, does not count. */
import { add, cross, dot, length, scale, sub, type Vec3 } from '../../src/engine/math/index.ts';

const FINGER = 0.015;
const JUST_OFF = 1e-3;
const WAYS: readonly Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export interface DrawnFloats {
  readonly mesh: Float32Array;
  readonly floats: number;
  readonly normalAt: number;
}

export interface DrawnPlace {
  readonly at: Vec3;
  readonly facing: Vec3;
  readonly corner: number;
}

type Outside = (at: Vec3, within: number) => number;

const threeAt = ({ mesh, floats }: DrawnFloats, corner: number, offset = 0): Vec3 => [...mesh.subarray(corner * floats + offset, corner * floats + offset + 3)] as unknown as Vec3;
const cornersOf = ({ mesh, floats }: DrawnFloats): number => mesh.length / floats;

function firstMet(drawn: DrawnFloats, from: Vec3, way: Vec3): { readonly metres: number; readonly isFromBehind: boolean } {
  let [nearest, isFromBehind] = [Infinity, false];
  for (let corner = 0; corner < cornersOf(drawn); corner += 3) {
    const first = threeAt(drawn, corner);
    const [one, other, beside] = [sub(threeAt(drawn, corner + 1), first), sub(threeAt(drawn, corner + 2), first), sub(from, first)];
    const aside = cross(way, other);
    const turned = dot(one, aside);
    const [along, over, metres] = [dot(beside, aside), dot(way, cross(beside, one)), dot(other, cross(beside, one))].map((each) => each / turned) as [number, number, number];
    if (along >= 0 && over >= 0 && along + over <= 1 && metres > 0 && metres < nearest) [nearest, isFromBehind] = [metres, dot(way, threeAt(drawn, corner, drawn.normalAt)) > 0];
  }
  return { metres: nearest, isFromBehind };
}

const offFrom = ({ at, facing }: DrawnPlace, metres: number): Vec3 => add(at, scale(facing, metres));

function isOutOfReach(drawn: DrawnFloats, place: DrawnPlace): boolean {
  const ahead = firstMet(drawn, offFrom(place, JUST_OFF), place.facing);
  return ahead.isFromBehind || ahead.metres < FINGER || WAYS.some((way) => firstMet(drawn, offFrom(place, FINGER), way).isFromBehind);
}

export function placesOn(drawn: DrawnFloats, count: number, roll: () => number): readonly DrawnPlace[] {
  const areas: number[] = [];
  for (let corner = 0; corner < cornersOf(drawn); corner += 3) {
    const [one, other, third] = [threeAt(drawn, corner), threeAt(drawn, corner + 1), threeAt(drawn, corner + 2)];
    areas.push((areas.at(-1) ?? 0) + length(cross(sub(other, one), sub(third, one))));
  }
  const cornerAt = (area: number): number => {
    let [low, high] = [0, areas.length - 1];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (areas[middle]! < area) low = middle + 1;
      else high = middle;
    }
    return low * 3;
  };
  return Array.from({ length: count }, () => {
    const corner = cornerAt(roll() * areas.at(-1)!);
    const [one, other] = [roll(), roll()].toSorted((a, b) => a - b) as [number, number];
    return { at: [one, other - one, 1 - other].map((share, nth) => scale(threeAt(drawn, corner + nth), share)).reduce(add), facing: threeAt(drawn, corner, drawn.normalAt), corner };
  });
}

export function missedOn(drawn: DrawnFloats, places: readonly DrawnPlace[], outside: Outside): readonly DrawnPlace[] {
  const isMissedFrom = (place: DrawnPlace): boolean => {
    const free = outside(offFrom(place, FINGER), 1);
    return free <= 0 || free > FINGER * 2;
  };
  const turned = (place: DrawnPlace): DrawnPlace => ({ ...place, facing: scale(place.facing, -1) });
  return places.filter((place) => isMissedFrom(place) && isMissedFrom(turned(place)) && !isOutOfReach(drawn, place));
}
