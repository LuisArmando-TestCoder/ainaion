/** @central The rooms of the story inside the thin roots: where each one opens from the broad root, where it lets people out again farther along, and what stands in it. Whoever wrote there wrote on the wall that is seen first, left a lamp burning and spilt some ink. The words are in script/room-messages.ts. */
import { diceOf } from '../sanctuary-plan.ts';
import { KNITTED, SIGNS } from '../script/lettering.ts';
import { ROOM_MESSAGES } from '../script/room-messages.ts';
import { brokenInto, textHeight, typeset } from '../script/typeset.ts';
import type { WallSign } from '../cave/cave-writing.ts';
import { FOOTPRINT } from '../terrain-params.ts';
import { type Hollow, hollowBeside, type HollowWish } from './hollow.ts';
import type { Root, Spot } from './root-plan.ts';
import type { RootSpace } from './root-space.ts';
import type { RestingPlace } from '../resting-places.ts';
import { normalize, sub, tangentPart } from '../../math/vec3.ts';

export const ROOMS = {
  footprints: { from: 0.31, to: 0.35, side: -1, radius: 4.2, tall: 3.8 },
  evenings: { from: 0.46, to: 0.505, side: -1, radius: 6.2, tall: 6.6 },
  window: { from: 0.0155, to: 0.0465, side: -1, radius: 5, tall: 4.4, opening: { toward: 0.24, half: 2.4, tall: 3.5, sill: 0.42 } },
} as const satisfies Record<string, HollowWish>;

export const ROOM_THINGS = {
  lamp: { turned: { footprints: 1.05, evenings: 1.05, window: 0.55 }, out: 0.54 },
  stain: { turned: -1.2, out: 0.58, wide: 0.55 },
  writing: { handHeight: 1.45, letter: 0.27, lines: { footprints: 2, evenings: 3, window: 4 }, proud: 1.02 },
  bench: { out: 0.26, half: 0.8, deep: 0.24, tall: 0.44 },
  prints: { step: 0.62, apart: 0.1, starts: 0.92, long: 2 * FOOTPRINT.length * 0.9 },
} as const;

export const EVENINGS = { count: 30, lowest: 1.06, wide: 0.14, mark: [1.52, -0.55], seed: 9, chosen: 11, unfinished: 22 } as const;

export type RoomName = keyof typeof ROOMS;

type Way = readonly [x: number, z: number];

export interface FootMark {
  readonly at: readonly [x: number, z: number];
  readonly ahead: readonly [x: number, z: number];
  readonly side: 1 | -1;
}

export interface EveningPatch {
  readonly toward: Spot;
  readonly tint: Spot;
  readonly strength: number;
  readonly isChosen: boolean;
  readonly isUnfinished: boolean;
}

export interface Bench {
  readonly at: Spot;
  readonly faces: Way;
  readonly half: number;
  readonly deep: number;
  readonly tall: number;
}

export interface Room {
  readonly name: RoomName;
  readonly hollow: Hollow;
  readonly away: readonly [x: number, z: number];
  readonly lamp: Spot;
  readonly stain: Spot;
  readonly prints: readonly FootMark[];
  readonly evenings: readonly EveningPatch[];
  readonly bench: Bench | undefined;
}

const wayTo = (from: Spot, to: Spot): Way => {
  const [x, z] = [to[0] - from[0], to[2] - from[2]];
  const metres = Math.hypot(x, z);
  return [x / metres, z / metres];
};

const turned = ([x, z]: Way, angle: number): Way => [x * Math.cos(angle) - z * Math.sin(angle), x * Math.sin(angle) + z * Math.cos(angle)];

function printsTo({ door, heart, radius }: Hollow): readonly FootMark[] {
  const { step, apart, starts } = ROOM_THINGS.prints;
  const ahead = wayTo(door, heart);
  const beside: Way = [ahead[1], -ahead[0]];
  const count = Math.floor((radius * starts) / step);
  const markAt = (short: number, side: 1 | -1): FootMark => ({ at: [heart[0] - ahead[0] * short + beside[0] * apart * side, heart[2] - ahead[1] * short + beside[1] * apart * side], ahead, side });
  return [...Array.from({ length: count }, (_, index) => markAt((count - index) * step, index % 2 === 0 ? 1 : -1)), markAt(0, 1), markAt(0, -1)];
}

function eveningsOf(): readonly EveningPatch[] {
  const { count, lowest, seed, chosen, unfinished } = EVENINGS;
  const dice = diceOf(seed, 5);
  const least = Math.cos(lowest);
  return Array.from({ length: count }, (_, index): EveningPatch => {
    const high = 1 - ((index + 0.5) / count) * (1 - least);
    const angle = index * Math.PI * (3 - Math.sqrt(5)) + 0.1 * (dice() - 0.5);
    const wide = Math.sqrt(1 - high * high);
    const wrong = index % 3;
    const [more, less] = [1.1 + 0.35 * dice(), 0.45 + 0.3 * dice()];
    const tint: Spot = wrong === 0 ? [more, less, less] : wrong === 1 ? [less, more, less * 1.2] : [0.5, 0.55, 0.75];
    const isChosen = index === chosen;
    return { toward: [wide * Math.cos(angle), high, wide * Math.sin(angle)], tint: isChosen ? [1, 1, 1] : tint, strength: isChosen ? 1 : wrong === 2 ? 0.15 + 0.25 * dice() : 0.7 + 0.5 * dice(), isChosen, isUnfinished: index === unfinished };
  });
}

function benchIn({ opening, heart, radius }: Hollow): Bench | undefined {
  if (!opening) return undefined;
  const { out, half, deep, tall } = ROOM_THINGS.bench;
  const faces: Way = [Math.sin(opening.toward), Math.cos(opening.toward)];
  return { at: [heart[0] + faces[0] * out * radius, heart[1], heart[2] + faces[1] * out * radius], faces, half, deep, tall };
}

export function planRooms(root: Root): readonly Room[] {
  return (Object.keys(ROOMS) as RoomName[]).map((name): Room => {
    const hollow = hollowBeside(root, ROOMS[name]);
    const { door, exit, heart, radius } = hollow;
    const [one, other] = [wayTo(heart, door), wayTo(heart, exit)];
    const size = Math.hypot(one[0] + other[0], one[1] + other[1]);
    const away: Way = [-(one[0] + other[0]) / size, -(one[1] + other[1]) / size];
    const spotAt = ({ turned: angle, out }: { readonly turned: number; readonly out: number }): Spot => {
      const [x, z] = turned(away, angle);
      return [heart[0] + x * out * radius, heart[1], heart[2] + z * out * radius];
    };
    return { name, hollow, away, lamp: spotAt({ turned: ROOM_THINGS.lamp.turned[name], out: ROOM_THINGS.lamp.out }), stain: spotAt(ROOM_THINGS.stain), prints: name === 'footprints' ? printsTo(hollow) : [], evenings: name === 'evenings' ? eveningsOf() : [], bench: benchIn(hollow) };
  });
}

export const restsInRooms = (space: RootSpace, rooms: readonly Room[]): readonly RestingPlace[] => rooms.flatMap(({ bench }) => {
  if (!bench) return [];
  const { at, faces: [x, z], tall, half, deep } = bench;
  const place = space.worldOf(at);
  return [{ at: place, faces: normalize(tangentPart(sub(space.worldOf([at[0] + x, at[1], at[2] + z]), place), normalize(place))), tall, half, deep, isOpenBehind: true }];
});

export function writeInRoom({ name, hollow: { heart, radius, tall }, away }: Room): readonly WallSign[] {
  const { handHeight, letter, lines, proud } = ROOM_THINGS.writing;
  const message = ROOM_MESSAGES[name];
  const text = typeset(KNITTED, brokenInto(KNITTED, message, lines[name]));
  const top = handHeight + (textHeight(KNITTED, text.lines) * letter) / 2 - letter;
  return text.signs.map(({ sign, x: left, line }): WallSign => {
    const up = top - line * KNITTED.line * letter;
    const reach = radius * Math.sqrt(1 - (up / tall) ** 2) * proud;
    const metres = (left - text.width / 2 + SIGNS[sign]!.width / 2) * letter;
    const [x, z] = turned(away, metres / reach);
    return { sign, at: [heart[0] + x * reach, heart[1] + up, heart[2] + z * reach], across: [-z, 0, x], up: [0, 1, 0], out: [-x, 0, -z], size: letter, phase: metres, message };
  });
}

export function roomHolding(rooms: readonly Room[], [x, y, z]: Spot, wider = 0): Room | undefined {
  return rooms.find(({ hollow: { heart, radius, tall } }) => Math.hypot((x - heart[0]) / (radius + wider), Math.max(0, y - heart[1]) / (tall + wider), (z - heart[2]) / (radius + wider)) < 1 && y > heart[1] - 1.5);
}
