/** @central The great hall of the temple, as numbers: one high room one can walk into, with a gallery upstairs on three sides, two flights that lead there, a balcony before it and a well of light over the middle. Hall space is front (toward the door), height above the hall's floor, and side. SHRINE holds every size in metres, SHRINE_WINDOWS every opening the light comes through; the meshes, the light in the hall, the feet, the camera and the ears all read the same numbers. The panes of one row stand evenly, so that the light finds the nearest one without searching. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Deck } from './timberwork.ts';
import type { Sight } from './voxel-sight.ts';

export const SHRINE = {
  floor: 0.45,
  plinth: { front: 14.2, back: 10.6, side: 14.3 },
  step: { deep: 0.36, side: 3, count: 3 },
  hall: { front: 9.5, side: 12.5, wall: 0.6, tall: 10 },
  gallery: { level: 5, thick: 0.24, front: 6.4, side: 9.4, rail: 1 },
  flight: { from: -8.6, to: 0, landing: 1.7, inner: 7.9, outer: 9.4, rail: 0.14, treads: 28 },
  balcony: { front: 13.7, side: 13.1 },
  skirt: { low: 4.42, tall: 0.95, out: 2.1 },
  well: { front: 4.3, side: 4.3, wall: 0.36, tall: 14.8 },
  dome: 2.3,
  eaves: 1.9,
  upperEaves: 1.5,
  roofMeets: 12.2,
  upperRoof: 3.4,
  door: { side: 1.5, tall: 3.9 },
  highDoor: { tall: 3.1 },
  column: { front: 4.9, side: 4.9, reach: 0.4 },
  altar: { front: -7.55, side: 0, deep: 1.45, wide: 2.7, tall: 1.1 },
  seat: [-7.73, 1.62, 0],
  statue: 4.25,
  censer: { front: -3.6, side: 0, reach: 0.46, tall: 1.3 },
  drum: { front: 7.3, side: -9.8, reach: 0.75, tall: 1.9 },
  bell: { front: 7.3, side: 9.8, reach: 0.7, tall: 2.3 },
  attendants: [[-8.2, -4.5], [-8.2, 4.5]],
  attendant: { reach: 0.8, tall: 1.7 },
  porch: { front: 13.25, sides: [-12.6, -8.6, -4.4, 4.4, 8.6, 12.6], reach: 0.22 },
  benches: [[2.6, 11.9], [-2.6, 11.9], [2.6, -11.9], [-2.6, -11.9]],
  bench: { half: 1.1, deep: 0.3, tall: 0.44, pad: 0.05 },
  cushions: {
    hall: [2.6, 1.2, -0.2, -1.6].flatMap((front) => [1.3, -1.3, 2.7, -2.7].map((side) => [front, side] as const)),
    gallery: [-10.6, -8.2, 8.2, 10.6].map((side) => [8.4, side] as const),
  },
  cushion: { reach: 0.38, tall: 0.15 },
  lanterns: [[3, 6.6, -4.9], [3, 6.6, 4.9], [-3, 6.6, -4.9], [-3, 6.6, 4.9], [7.9, 3.1, -5], [7.9, 3.1, 5], [0, 9.6, 0]],
  body: 0.28,
  view: { insideDoor: 1.6, aside: 0, up: 0.3 },
  hallReach: 15.4,
  fadesBy: 2.5,
} as const;

export const paneShapes = ['none', 'lancet', 'rose', 'door', 'moon', 'lattice'] as const;
export type PaneShape = (typeof paneShapes)[number];

export interface Pane {
  readonly shape: PaneShape;
  readonly along: number;
  readonly low: number;
  readonly half: number;
  readonly tall: number;
  readonly picture: number;
}

export const glassPictures = ['peaks', 'lotus', 'waves', 'rose'] as const;
export const isGlazed = ({ shape }: Pane): boolean => shape === 'lancet' || shape === 'rose';
export const isOpening = ({ shape }: Pane): boolean => shape !== 'none';

export const PANE_PITCH = { long: 5, short: 3.7, well: 1.7 } as const;
const PANES_IN_ROW = 5;

type Sort = 'glass' | 'waves' | 'moon' | 'lattice' | 'door' | 'highDoor' | 'rose' | 'none' | 'flower' | 'crest';

function pane(sort: Sort, along: number, pitch: number): Pane {
  const { door, highDoor, gallery } = SHRINE;
  const half = pitch === PANE_PITCH.long ? 1.35 : 1.2;
  if (sort === 'door') return { shape: 'door', along, low: 0, half: door.side, tall: door.tall, picture: 0 };
  if (sort === 'highDoor') return { shape: 'door', along, low: gallery.level, half: door.side, tall: highDoor.tall, picture: 0 };
  if (sort === 'moon') return { shape: 'moon', along, low: 1.05, half: 1.4 * (half / 1.35), tall: 2.8 * (half / 1.35), picture: 0 };
  if (sort === 'lattice') return { shape: 'lattice', along, low: 0.95, half, tall: 2.9, picture: 0 };
  if (sort === 'rose') return { shape: 'rose', along, low: 3.9, half: 2.35, tall: 4.7, picture: 3 };
  if (sort === 'waves') return { shape: 'lancet', along, low: 12, half: 0.62, tall: 2.35, picture: 2 };
  if (sort === 'none') return { shape: 'none', along, low: -100, half: 0.1, tall: 0.1, picture: 0 };
  if (sort === 'crest') return { shape: 'lancet', along, low: 5.75, half: 1.05, tall: 3.65, picture: 0 };
  return { shape: 'lancet', along, low: 5.75, half: 1.05, tall: 3.65, picture: sort === 'flower' ? 1 : 0 };
}

const rowOf = (pitch: number, sorts: readonly Sort[]): readonly Pane[] => sorts.map((sort, index) => pane(sort, (index - (PANES_IN_ROW - 1) / 2) * pitch, pitch));

export const SHRINE_WINDOWS = {
  front: rowOf(PANE_PITCH.long, ['lattice', 'moon', 'door', 'moon', 'lattice']),
  back: rowOf(PANE_PITCH.long, ['moon', 'none', 'rose', 'none', 'moon']),
  aside: rowOf(PANE_PITCH.short, ['moon', 'lattice', 'moon', 'lattice', 'moon']),
  highFront: rowOf(PANE_PITCH.long, ['flower', 'crest', 'highDoor', 'crest', 'flower']),
  highBack: rowOf(PANE_PITCH.long, ['flower', 'crest', 'rose', 'crest', 'flower']),
  highAside: rowOf(PANE_PITCH.short, ['flower', 'crest', 'flower', 'crest', 'flower']),
  well: rowOf(PANE_PITCH.well, ['waves', 'waves', 'waves', 'waves', 'waves']),
} as const satisfies Record<string, readonly Pane[]>;

const { hall, gallery, flight, balcony, well, door, column, altar, censer, drum, bell, attendants, attendant, porch, plinth, step, benches, bench } = SHRINE;
const STANDS = [
  ...[1, -1].flatMap((front) => [1, -1].map((side) => ({ at: [front * column.front, side * column.side], reach: column.reach, tall: hall.tall }))),
  ...[censer, drum, bell].map(({ front, side, reach, tall }) => ({ at: [front, side], reach, tall })),
  ...attendants.map((at) => ({ at, ...attendant })),
];
const PORCH = porch.sides.map((side) => ({ at: [porch.front, side] }));

const tallestAt = (front: number, side: number): number =>
  STANDS.reduce((top, { at, reach, tall }) => ((front - at[0]!) ** 2 + (side - at[1]!) ** 2 < (reach + SHRINE.body) ** 2 ? Math.max(top, tall) : top), 0);

const benchAt = (front: number, side: number): number => (benches.some(([f, s]) => Math.abs(front - f) < bench.half && Math.abs(side - s) < bench.deep) ? bench.tall : 0);

function flightAt(front: number, across: number): number {
  const { from, to, landing, inner, outer, rail, treads } = flight;
  if (across < inner - rail || across > outer || front < from || front > landing + rail) return 0;
  const climbed = front >= to ? gallery.level : (Math.ceil(((front - from) / (to - from)) * treads) / treads) * gallery.level;
  return across < inner || front > landing ? climbed + gallery.rail : climbed;
}

function floorInHall(front: number, side: number): number {
  const [out, across] = [Math.abs(front), Math.abs(side)];
  const isInDoorway = front > 0 && across < door.side - SHRINE.body / 2;
  if (!isInDoorway && (out > hall.front - SHRINE.body || across > hall.side - SHRINE.body)) return hall.tall;
  if (Math.abs(front - altar.front) < altar.deep + SHRINE.body && across < altar.wide + SHRINE.body) return altar.tall + 1;
  return Math.max(tallestAt(front, side), flightAt(front, across), benchAt(front, side));
}

export const inHallFootprint = (front: number, side: number): boolean => front > -plinth.back && front < plinth.front + step.count * step.deep && Math.abs(side) < plinth.side;

function besideHall(front: number, side: number): number {
  if (front > -plinth.back && front < plinth.front && Math.abs(side) < plinth.side) return 0;
  const stairs = Math.ceil((plinth.front + step.count * step.deep - front) / step.deep);
  return front > 0 && Math.abs(side) < step.side && stairs > 0 ? (stairs / (step.count + 1) - 1) * SHRINE.floor : -Infinity;
}

export function shrineTopAt(front: number, side: number): number {
  if (Math.abs(front) < hall.front + hall.wall && Math.abs(side) < hall.side + hall.wall) return floorInHall(front, side);
  if (PORCH.some(({ at: [f, s] }) => (front - f!) ** 2 + (side - s!) ** 2 < (porch.reach + 0.1) ** 2)) return gallery.level - gallery.thick;
  return besideHall(front, side);
}

export function shrineFloorAt(front: number, side: number): number {
  const across = Math.abs(side);
  const isOnTreads = front < flight.landing && across > flight.inner;
  return isOnTreads ? Math.max(0, flightAt(front, across)) : besideHall(front, side);
}

export interface Shrine {
  readonly floor: Vec3;
  readonly front: Vec3;
  readonly up: Vec3;
  readonly side: Vec3;
}

export function shrineOn({ foot, ahead }: { readonly foot: Vec3; readonly ahead: Vec3 }): Shrine {
  const up = normalize(foot);
  return { floor: foot, front: ahead, up, side: cross(ahead, up) };
}

export function inShrine({ floor, front, up, side }: Shrine, world: Vec3): Vec3 {
  const from = sub(world, floor);
  return [dot(from, front), dot(from, up), dot(from, side)];
}

export const fromShrine = ({ floor, front, up, side }: Shrine, [x, y, z]: Vec3): Vec3 => add(floor, add(scale(front, x), add(scale(up, y), scale(side, z))));

export function shrineUnder(shrines: readonly Shrine[], direction: Vec3, metres: number = SHRINE.hallReach): Shrine | undefined {
  return shrines.find(({ up, floor }) => dot(up, direction) > Math.cos(metres / length(floor)));
}

export function shareInHall(shrines: readonly Shrine[], eye: Vec3): number {
  const shrine = shrineUnder(shrines, normalize(eye), SHRINE.hallReach + SHRINE.fadesBy);
  if (!shrine) return 0;
  const [front, height, side] = inShrine(shrine, eye);
  const outside = Math.max(Math.abs(front) - hall.front, Math.abs(side) - hall.side, -height, height - well.tall - SHRINE.dome);
  return Math.max(0, Math.min(1, 1 - outside / SHRINE.fadesBy));
}

export function hallDecks(shrine: Shrine): readonly Deck[] {
  const deck = (from: Vec3, to: Vec3, half: number, across: Vec3, keeps: { readonly right: (middle: Vec3) => boolean; readonly left: (middle: Vec3) => boolean; readonly ends: boolean }): Deck => {
    const metres = length(sub(to, from));
    const strides = Math.ceil(metres / 0.85);
    const local = Array.from({ length: strides + 1 }, (_, index) => add(from, scale(sub(to, from), index / strides)));
    const turned = (v: Vec3): Vec3 => add(scale(shrine.front, v[0]), scale(shrine.side, v[2]));
    const middles = local.slice(1).map((at, index) => scale(add(at, local[index]!), 0.5));
    return { kind: 'landing', at: local.map((at) => fromShrine(shrine, at)), along: local.map(() => turned(normalize(sub(to, from)))), across: local.map(() => turned(across)), half, isStepped: false, isMeadow: true, keeps: { right: middles.map(keeps.right), left: middles.map(keeps.left), start: keeps.ends, end: keeps.ends }, sways: -1 };
  };
  const level = gallery.level;
  const never = (): boolean => false;
  const always = (): boolean => true;
  const [frontHalf, sideHalf] = [(hall.front - gallery.front) / 2, (hall.side - gallery.side) / 2];
  const isAtLanding = ([front]: Vec3): boolean => front > flight.to && front < flight.landing;
  return [
    deck([hall.front - frontHalf, level, -hall.side], [hall.front - frontHalf, level, hall.side], frontHalf, [1, 0, 0], { right: never, left: always, ends: false }),
    ...[1, -1].map((sign) => deck([-hall.front, level, sign * (hall.side - sideHalf)], [hall.front, level, sign * (hall.side - sideHalf)], sideHalf, [0, 0, sign], { right: never, left: (middle) => !isAtLanding(middle), ends: false })),
    deck([hall.front - 0.9, level, 0], [hall.front + hall.wall + 0.9, level, 0], door.side - 0.12, [0, 0, 1], { right: always, left: always, ends: false }),
    deck([(hall.front + hall.wall + balcony.front) / 2, level, -balcony.side], [(hall.front + hall.wall + balcony.front) / 2, level, balcony.side], (balcony.front - hall.front - hall.wall) / 2, [1, 0, 0], { right: always, left: never, ends: true }),
  ];
}

const inGallery = (front: number, across: number): boolean => front > gallery.front || across > gallery.side;

export function isWallOf([front, height, side]: Vec3): boolean {
  const [out, across] = [Math.abs(front), Math.abs(side)];
  if (height < -0.1 || across > hall.side + hall.wall) return false;
  if (out > hall.front + hall.wall) return front > 0 && front < balcony.front && height < gallery.level && height > gallery.level - gallery.thick;
  if (height < hall.tall) {
    if (out <= hall.front && across <= hall.side) {
      if (height < gallery.level && height > gallery.level - gallery.thick && inGallery(front, across)) return true;
      const tread = flightAt(front, across);
      return tread > 0 && across > flight.inner && front < flight.landing && height < tread - 0.05;
    }
    const isDoor = height < door.tall || (height > gallery.level && height < gallery.level + SHRINE.highDoor.tall);
    return !(front > 0 && across < door.side && isDoor);
  }
  const isInWell = out < well.front && across < well.side;
  if (height < SHRINE.roofMeets) return !isInWell;
  if (out > well.front + well.wall || across > well.side + well.wall) return false;
  return height < well.tall ? !isInWell : height < well.tall + SHRINE.upperRoof;
}

const SIGHT_STEP = 0.16;
const SEEN_WITHIN = 19;
const SIGHT_MIDDLE = 7;

function clearInShrine(shrine: Shrine, from: Vec3, to: Vec3): number {
  const middle = add(shrine.floor, scale(shrine.up, SIGHT_MIDDLE));
  const way = sub(to, from);
  const metres = length(way);
  if (metres < 1e-6) return 1;
  const nearest = dot(sub(middle, from), way) / (metres * metres);
  const missesBy = length(sub(add(from, scale(way, Math.max(0, Math.min(1, nearest)))), middle));
  if (missesBy > SEEN_WITHIN) return 1;
  const half = Math.sqrt(SEEN_WITHIN ** 2 - Math.min(SEEN_WITHIN, length(sub(add(from, scale(way, nearest)), middle))) ** 2) / metres;
  const [a, b] = [inShrine(shrine, from), inShrine(shrine, to)];
  const [enters, leaves] = [Math.max(0, nearest - half), Math.min(1, nearest + half)];
  const steps = Math.ceil(((leaves - enters) * metres) / SIGHT_STEP);
  for (let at = 0; at <= steps; at++) {
    const share = enters + ((leaves - enters) * at) / Math.max(1, steps);
    if (isWallOf([a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share])) return share;
  }
  return 1;
}

export function sightInShrines(open: Sight, shrines: readonly Shrine[]): Sight {
  const isBeside = ({ up }: Shrine, at: Vec3): boolean => dot(up, normalize(at)) > 0.99;
  const clearShare = (from: Vec3, to: Vec3): number => {
    const beside = shrines.find((shrine) => isBeside(shrine, from));
    const share = open.clearShare(from, to);
    return beside ? Math.min(share, clearInShrine(beside, from, to)) : share;
  };
  return { clearShare, clear: (from, to) => clearShare(from, to) === 1 };
}
