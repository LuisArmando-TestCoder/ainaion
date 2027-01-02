/** @central A thing as the balls round its own parts, so that it is drawn while any part of it touches the edges of a picture and never only because one loose ball round all of it does. `partsRound` gathers measured spots, by whatever they belong to, into one ball for each part and one round the whole; a spot that may stir counts with all its stirring. `standsIn` asks for a thing that stands somewhere, turned and sized: the edges of the picture are carried into its own frame once, the whole is asked first, and its parts only while the whole is in question. */
import type { Plane } from './frustum.ts';
import { cross, dot, type Vec3 } from './vec3.ts';

export interface Part {
  readonly middle: Vec3;
  readonly reach: number;
}

export interface OwnPart extends Part {
  readonly part: number;
}

export interface Parted {
  readonly whole: Part;
  readonly parts: readonly OwnPart[];
}

export interface PartSpot {
  readonly part: number;
  readonly at: Vec3;
  readonly stirs: number;
}

export interface StandingThing {
  readonly foot: Vec3;
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly size: number;
  readonly wide: number;
}

export type Lifted = (part: Part) => readonly [least: number, most: number];

const UNLIFTED: Lifted = () => [0, 0];

interface Box {
  readonly low: [number, number, number];
  readonly high: [number, number, number];
}

const emptyBox = (): Box => ({ low: [Infinity, Infinity, Infinity], high: [-Infinity, -Infinity, -Infinity] });

function stretch({ low, high }: Box, at: Vec3): void {
  for (let axis = 0; axis < 3; axis++) {
    low[axis] = Math.min(low[axis]!, at[axis]!);
    high[axis] = Math.max(high[axis]!, at[axis]!);
  }
}

const middleOf = ({ low, high }: Box): Vec3 => [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2];

const farTo = (middle: Vec3, { at, stirs }: PartSpot): number => Math.hypot(at[0] - middle[0], at[1] - middle[1], at[2] - middle[2]) + stirs;

export function partsRound(spots: () => Iterable<PartSpot>): Parted {
  const [around, boxes] = [emptyBox(), new Map<number, Box>()];
  for (const { part, at } of spots()) {
    if (!boxes.has(part)) boxes.set(part, emptyBox());
    stretch(boxes.get(part)!, at);
    stretch(around, at);
  }
  const middles = new Map([...boxes].map(([part, box]) => [part, middleOf(box)]));
  const reaches = new Map<number, number>();
  const middle = middleOf(around);
  let reach = 0;
  for (const spot of spots()) {
    reaches.set(spot.part, Math.max(reaches.get(spot.part) ?? 0, farTo(middles.get(spot.part)!, spot)));
    reach = Math.max(reach, farTo(middle, spot));
  }
  return { whole: { middle, reach }, parts: [...middles].map(([part, place]) => ({ part, middle: place, reach: reaches.get(part)! })) };
}

export function standsIn(planes: readonly Plane[], { whole, parts }: Parted, { foot, up, ahead, size, wide }: StandingThing, lifted: Lifted = UNLIFTED): boolean {
  const aside = cross(up, ahead);
  const edges = planes.map((plane) => {
    const inward: Vec3 = [plane[0], plane[1], plane[2]];
    return [dot(inward, ahead) * size * wide, dot(inward, up) * size, dot(inward, aside) * size * wide, dot(inward, foot) + plane[3]] as const;
  });
  const swells = size * Math.max(1, wide);
  const touches = (part: Part): boolean => {
    const [least, most] = lifted(part);
    const reach = part.reach * swells + (most - least) / 2;
    const [x, y, z] = [part.middle[0], part.middle[1] + (least + most) / 2 / size, part.middle[2]];
    return edges.every(([over, above, beside, from]) => over * x + above * y + beside * z + from > -reach);
  };
  return touches(whole) && parts.some(touches);
}
