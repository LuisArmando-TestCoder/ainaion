/** @central The temple on top of a stair rock, as numbers: a Shaolin hall one can walk into, two stupas and the flag poles. Hall space is front (toward the door, where the stairway arrives), height above the hall's floor, and side. SHRINE holds every size in metres, SHRINE_WINDOWS every opening the light comes through; the meshes, the light in the hall, the feet, the camera and the ears all read the same numbers. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { CARVED_STAIR } from './stair-rock.ts';
import type { Sight } from './voxel-sight.ts';

export const SHRINE = {
  faces: CARVED_STAIR.turn * 0.95,
  floor: 0.45,
  plinth: { front: 7.7, side: 6.9 },
  step: { deep: 0.36, side: 2.1, count: 3 },
  hall: { front: 6.5, side: 5.7, wall: 0.5, tall: 5.5 },
  well: { front: 3.1, side: 2.9, wall: 0.3, tall: 10.4 },
  dome: 1.75,
  eaves: 1.25,
  upperEaves: 1.05,
  roofMeets: 7.35,
  upperRoof: 2.7,
  door: { side: 1.3, tall: 3.6 },
  column: { front: 3.3, side: 3.1, reach: 0.3 },
  altar: { front: -5.05, side: 0, deep: 1.25, wide: 2.15, tall: 0.95 },
  seat: [-5.35, 1.4, 0],
  censer: { front: -2.2, side: 0, reach: 0.42, tall: 1.25 },
  drum: { front: 5.05, side: -4.5, reach: 0.62, tall: 1.9 },
  bell: { front: 5.05, side: 4.5, reach: 0.62, tall: 2.3 },
  dummy: { front: -3.6, side: 4.6, reach: 0.3, tall: 1.7 },
  attendants: [[-5.6, -4.2], [-5.6, 4.2]],
  attendant: { reach: 0.62, tall: 2.1 },
  porch: { front: 7.35, sides: [-6.3, -2.35, 2.35, 6.3], reach: 0.17 },
  stupas: [[-0.6, 9], [-0.6, -9]],
  stupa: { reach: 0.95, tall: 2.1, spire: 3.7 },
  poles: [[7.4, -8], [7.4, 8], [-8.6, 5.4], [-8.6, -5.4]],
  pole: { reach: 0.09, tall: 6.2 },
  lanterns: [[2.2, 3.75, -2], [2.2, 3.75, 2], [-0.6, 3.75, -4.6], [-0.6, 3.75, 4.6], [4.7, 3.75, 0], [0, 6.6, 0]],
  body: 0.28,
  hallReach: 11,
  fadesBy: 2.5,
} as const;

export type PaneShape = 'lancet' | 'rose' | 'door';

export interface Pane {
  readonly shape: PaneShape;
  readonly along: number;
  readonly low: number;
  readonly half: number;
  readonly tall: number;
  readonly picture: number;
}

export const GLASS_PICTURES = ['peaks', 'lotus', 'stars', 'rose'] as const;
const lancet = (along: number, low: number, half: number, tall: number, picture: (typeof GLASS_PICTURES)[number]): Pane => ({ shape: 'lancet', along, low, half, tall, picture: GLASS_PICTURES.indexOf(picture) });

export const SHRINE_WINDOWS = {
  front: [{ shape: 'door', along: 0, low: 0, half: SHRINE.door.side, tall: SHRINE.door.tall, picture: 0 }, lancet(-3.6, 1.25, 0.85, 3.8, 'lotus'), lancet(3.6, 1.25, 0.85, 3.8, 'lotus')],
  back: [{ shape: 'rose', along: 0, low: 1.75, half: 1.8, tall: 3.6, picture: 3 }, lancet(-4.2, 1.25, 0.75, 3.8, 'lotus'), lancet(4.2, 1.25, 0.75, 3.8, 'lotus')],
  aside: [lancet(-4.2, 1.25, 0.9, 3.85, 'lotus'), lancet(0, 1.25, 0.9, 3.85, 'peaks'), lancet(4.2, 1.25, 0.9, 3.85, 'lotus')],
  well: [lancet(-1.9, 7.75, 0.6, 2.2, 'stars'), lancet(0, 7.75, 0.6, 2.2, 'stars'), lancet(1.9, 7.75, 0.6, 2.2, 'stars')],
} as const satisfies Record<string, readonly Pane[]>;

const [FACE_AHEAD, FACE_ASIDE] = [Math.cos(SHRINE.faces), Math.sin(SHRINE.faces)];
const { hall, well, door, column, altar, censer, drum, bell, dummy, attendants, attendant, porch, stupas, stupa, poles, pole, plinth, step } = SHRINE;
const FLOOR = CARVED_STAIR.tall + SHRINE.floor;
const STANDS = [
  ...[1, -1].flatMap((front) => [1, -1].map((side) => ({ at: [front * column.front, side * column.side], reach: column.reach, tall: hall.tall }))),
  ...[censer, drum, bell, dummy].map(({ front, side, reach, tall }) => ({ at: [front, side], reach, tall })),
  ...attendants.map((at) => ({ at, ...attendant })),
];
const OUTSIDE = [
  ...porch.sides.map((side) => ({ at: [porch.front, side], reach: porch.reach, tall: SHRINE.floor + hall.tall })),
  ...stupas.map((at) => ({ at, reach: stupa.reach, tall: stupa.tall })),
  ...poles.map((at) => ({ at, reach: pole.reach, tall: pole.tall })),
];

export const shrinePoint = (front: number, side: number): readonly [ahead: number, aside: number] => [front * FACE_AHEAD - side * FACE_ASIDE, front * FACE_ASIDE + side * FACE_AHEAD];

const tallestAt = (stands: readonly { readonly at: readonly number[]; readonly reach: number; readonly tall: number }[], front: number, side: number, room: number): number =>
  stands.reduce((top, { at, reach, tall }) => ((front - at[0]!) ** 2 + (side - at[1]!) ** 2 < (reach + room) ** 2 ? Math.max(top, tall) : top), -Infinity);

function floorInHall(front: number, side: number): number {
  const [out, across] = [Math.abs(front), Math.abs(side)];
  const isInDoorway = front > 0 && across < door.side - SHRINE.body / 2;
  if (!isInDoorway && (out > hall.front - SHRINE.body || across > hall.side - SHRINE.body)) return hall.tall;
  if (Math.abs(front - altar.front) < altar.deep + SHRINE.body && across < altar.wide + SHRINE.body) return altar.tall + 1;
  return Math.max(0, tallestAt(STANDS, front, side, SHRINE.body));
}

export function shrineTopAt(ahead: number, aside: number): number {
  const [front, side] = [ahead * FACE_AHEAD + aside * FACE_ASIDE, aside * FACE_AHEAD - ahead * FACE_ASIDE];
  if (Math.abs(front) < hall.front + hall.wall && Math.abs(side) < hall.side + hall.wall) return FLOOR + floorInHall(front, side);
  const standing = tallestAt(OUTSIDE, front, side, 0);
  if (standing > 0) return CARVED_STAIR.tall + standing;
  if (Math.abs(front) < plinth.front && Math.abs(side) < plinth.side) return FLOOR;
  const stairs = Math.ceil((plinth.front + step.count * step.deep - front) / step.deep);
  return front > 0 && Math.abs(side) < step.side && stairs > 0 ? CARVED_STAIR.tall + Math.min(1, stairs / (step.count + 1)) * SHRINE.floor : -Infinity;
}

export interface Shrine {
  readonly floor: Vec3;
  readonly front: Vec3;
  readonly up: Vec3;
  readonly side: Vec3;
}

export function shrineOn({ foot, up, ahead }: { readonly foot: Vec3; readonly up: Vec3; readonly ahead: Vec3 }): Shrine {
  const aside = cross(ahead, up);
  const turned = (a: number, b: number): Vec3 => add(scale(ahead, a), scale(aside, b));
  return { floor: add(foot, scale(up, FLOOR)), front: turned(FACE_AHEAD, FACE_ASIDE), up, side: turned(-FACE_ASIDE, FACE_AHEAD) };
}

export function inShrine({ floor, front, up, side }: Shrine, world: Vec3): Vec3 {
  const from = sub(world, floor);
  return [dot(from, front), dot(from, up), dot(from, side)];
}

export const fromShrine = ({ floor, front, up, side }: Shrine, [x, y, z]: Vec3): Vec3 => add(floor, add(scale(front, x), add(scale(up, y), scale(side, z))));

export function shrineUnder(shrines: readonly Shrine[], direction: Vec3, metres = SHRINE.hallReach): Shrine | undefined {
  return shrines.find(({ up, floor }) => dot(up, direction) > Math.cos(metres / length(floor)));
}

export function shareInHall(shrines: readonly Shrine[], eye: Vec3): number {
  const shrine = shrineUnder(shrines, normalize(eye));
  if (!shrine) return 0;
  const [front, height, side] = inShrine(shrine, eye);
  const outside = Math.max(Math.abs(front) - hall.front, Math.abs(side) - hall.side, -height, height - well.tall - SHRINE.dome);
  return Math.max(0, Math.min(1, 1 - outside / SHRINE.fadesBy));
}

function isWallOf([front, height, side]: Vec3): boolean {
  const [out, across] = [Math.abs(front), Math.abs(side)];
  if (height < -0.1 || out > hall.front + hall.wall || across > hall.side + hall.wall) return false;
  if (height < hall.tall) return (out > hall.front || across > hall.side) && !(front > 0 && across < door.side && height < door.tall);
  const isInWell = out < well.front && across < well.side;
  if (height < SHRINE.roofMeets) return !isInWell;
  if (out > well.front + well.wall || across > well.side + well.wall) return false;
  return height < well.tall ? !isInWell : height < well.tall + SHRINE.upperRoof;
}

const SIGHT_STEP = 0.16;
const SEEN_WITHIN = 13;

function clearInShrine(shrine: Shrine, from: Vec3, to: Vec3): number {
  const middle = add(shrine.floor, scale(shrine.up, 5));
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
