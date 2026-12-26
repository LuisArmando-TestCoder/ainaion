/** @central Where the writing stands on the walls of a chamber. From the axis of the hall it feels for the wall on both sides, finds the stretches that no way opens in, gives every message a stretch, writes a wall in the largest letters that let all of its messages be alike, and sets an emblem between two messages. A sign is a small upright frame on the wall; the mesh lays the rock itself under it. */
import { SCRIPT } from '../script/alphabet.ts';
import { brokenInto, SETTING, textHeight, typeset, type SetText } from '../script/typeset.ts';
import { WALL_MESSAGES, WRITTEN_CHAMBER } from '../script/messages.ts';
import { CHAMBERS } from './cave-look.ts';
import type { CavePlant } from './cave-life.ts';
import { type CavePlace, type Spot, spotIn } from './cave-plan.ts';
import type { CaveShape } from './cave-shape.ts';

export const WALL_WRITING = {
  from: 1.3,
  to: 5.8,
  every: 0.5,
  feels: 0.2,
  mostWide: 1.32,
  jumps: 1.2,
  leastLetter: 0.42,
  mostLetter: 1.3,
  margin: 1.7,
  mostLines: 4,
  clears: { aside: 0.3, up: 0.4, out: 3.2, into: 1.5 },
  emblem: 2.4,
  emblems: ['◆', '◎', '❖'],
} as const;

export interface WallSign {
  readonly sign: string;
  readonly at: Spot;
  readonly across: Spot;
  readonly out: Spot;
  readonly size: number;
  readonly phase: number;
  readonly message: string;
}

interface WallPoint {
  readonly x: number;
  readonly z: number;
  readonly along: number;
}

interface Stretch {
  readonly points: readonly WallPoint[];
  readonly floor: number;
  readonly isWalkedBackwards: boolean;
}

const lengthOf = ({ points }: Stretch): number => points.at(-1)!.along - points[0]!.along;

function wallBeside(shape: CaveShape, place: CavePlace, forth: number, side: number): Spot | undefined {
  const { from, to, feels, mostWide } = WALL_WRITING;
  const reached = [from, (from + to) / 2, to].map((up) => {
    for (let metres = place.radius * 0.4; metres < place.radius * mostWide; metres += feels) {
      const [x, y, z] = spotIn(place, forth, side * metres, up);
      const column = shape.column(x, z);
      if (!column || shape.rock(column, y) > 0) return metres;
    }
    return undefined;
  });
  return reached.some((metres) => metres === undefined) ? undefined : spotIn(place, forth, side * reached[1]!);
}

function wallStretches(shape: CaveShape, place: CavePlace, side: number): readonly Stretch[] {
  const { every, jumps } = WALL_WRITING;
  const count = Math.floor((2 * place.long) / every);
  const stretches: WallPoint[][] = [];
  let current: WallPoint[] | undefined;
  for (let step = 0; step <= count; step++) {
    const spot = wallBeside(shape, place, side * (step * every - place.long), side);
    const last = current?.at(-1);
    const metres = spot && last ? Math.hypot(spot[0] - last.x, spot[2] - last.z) : 0;
    if (!spot || metres > jumps) current = undefined;
    if (!spot) continue;
    if (!current) stretches.push((current = []));
    current.push({ x: spot[0], z: spot[2], along: (current.at(-1)?.along ?? 0) + (current.length > 0 ? metres : 0) });
  }
  return stretches.filter((points) => points.length > 2).map((points) => ({ points, floor: place.at[1], isWalkedBackwards: side < 0 }));
}

function frameAt({ points, floor }: Stretch, along: number, reach: number): Pick<WallSign, 'at' | 'across' | 'out'> {
  const pointAt = (metres: number): readonly [number, number] => {
    const index = Math.max(1, Math.min(points.length - 1, points.findIndex((point) => point.along >= metres)));
    const [from, to] = [points[index - 1]!, points[index]!];
    const share = (metres - from.along) / Math.max(1e-6, to.along - from.along);
    return [from.x + (to.x - from.x) * share, from.z + (to.z - from.z) * share];
  };
  const [left, right] = [pointAt(along - reach), pointAt(along + reach)];
  const [x, z] = [right[0] - left[0], right[1] - left[1]];
  const size = Math.max(1e-6, Math.hypot(x, z));
  return { at: [(left[0] + right[0]) / 2, floor, (left[1] + right[1]) / 2], across: [x / size, 0, z / size], out: [-z / size, 0, x / size] };
}

interface Fitted {
  readonly text: SetText;
  readonly letter: number;
}

const letterFor = ({ width, lines }: SetText, room: number): number => Math.min(WALL_WRITING.mostLetter, room / width, (WALL_WRITING.to - WALL_WRITING.from) / textHeight(lines));

const settings = (message: string): readonly SetText[] => Array.from({ length: WALL_WRITING.mostLines }, (_, index) => typeset(brokenInto(message, index + 1)));

function fitted(message: string, room: number): Fitted {
  return settings(message).map((text) => ({ text, letter: letterFor(text, room) })).reduce((best, next) => (next.letter > best.letter + 1e-6 ? next : best));
}

function roomFor(message: string, letter: number): number {
  const rooms = settings(message).filter((text) => letterFor(text, Infinity) >= letter).map(({ width }) => width * letter);
  return Math.min(...rooms) + 2 * WALL_WRITING.margin;
}

interface Share {
  readonly message: string;
  readonly from: number;
  readonly to: number;
}

function commonLetter(messages: readonly string[], metres: number): number {
  let [low, high] = [0, WALL_WRITING.mostLetter as number];
  for (let halving = 0; halving < 16; halving++) {
    const middle = (low + high) / 2;
    if (messages.reduce((sum, message) => sum + roomFor(message, middle), 0) <= metres) low = middle;
    else high = middle;
  }
  return low;
}

function sharesOf(messages: readonly string[], stretch: Stretch): readonly Share[] {
  const letter = commonLetter(messages, lengthOf(stretch));
  const rooms = messages.map((message) => roomFor(message, letter));
  const spare = (lengthOf(stretch) - rooms.reduce((sum, room) => sum + room, 0)) / messages.length;
  let from = 0;
  return messages.map((message, index) => {
    const share = { message, from, to: from + rooms[index]! + spare };
    from = share.to;
    return share;
  });
}

function sharedOut(messages: readonly string[], stretches: readonly Stretch[]): Map<Stretch, string[]> {
  const kept = new Map<Stretch, string[]>(stretches.map((stretch) => [stretch, []]));
  for (const message of [...messages].sort((a, b) => b.length - a.length)) {
    const letterIn = (stretch: Stretch): number => commonLetter([...kept.get(stretch)!, message], lengthOf(stretch));
    const best = stretches.reduce((most, next) => (letterIn(next) > letterIn(most) + 1e-6 ? next : most));
    kept.get(best)!.push(message);
  }
  return kept;
}

function writtenOn(stretch: Stretch, { message, from, to }: Share): WallSign[] {
  const middle = (from + to) / 2;
  const { text, letter } = fitted(message, to - from - 2 * WALL_WRITING.margin);
  if (letter < WALL_WRITING.leastLetter) throw new Error(`No wall of the caves has room for "${message}"`);
  const centre = (WALL_WRITING.from + WALL_WRITING.to) / 2;
  const foot = centre + ((text.lines - 1) * SETTING.line * letter) / 2 - letter * 0.5;
  return text.signs.map(({ sign, x, line }): WallSign => {
    const half = (SCRIPT[sign]!.width * letter) / 2;
    const along = middle + (x - text.width / 2) * letter + half;
    const { at, across, out } = frameAt(stretch, along, half);
    return { sign, at: [at[0], at[1] + foot - line * SETTING.line * letter, at[2]], across, out, size: letter, phase: along, message };
  });
}

function emblemOn(stretch: Stretch, sign: string, along: number): WallSign {
  const { emblem, from, to } = WALL_WRITING;
  const { at, across, out } = frameAt(stretch, along, emblem / 2);
  return { sign, at: [at[0], at[1] + (from + to) / 2 - emblem / 2, at[2]], across, out, size: emblem, phase: along, message: sign };
}

export function writeOnWalls(shape: CaveShape): readonly WallSign[] {
  const place = shape.plan.places.find(({ chamber }) => chamber !== undefined && CHAMBERS[chamber]!.name === WRITTEN_CHAMBER)!;
  const stretches = [1, -1].flatMap((side) => wallStretches(shape, place, side));
  let emblems = 0;
  const nextEmblem = (): string => WALL_WRITING.emblems[emblems++ % WALL_WRITING.emblems.length]!;
  return [...sharedOut(WALL_MESSAGES, stretches)].flatMap(([stretch, shared]) => {
    const walked = WALL_MESSAGES.filter((message) => shared.includes(message));
    const messages = stretch.isWalkedBackwards ? walked.reverse() : walked;
    const shares = sharesOf(messages, stretch);
    return [...shares.flatMap((share) => writtenOn(stretch, share)), ...shares.slice(1).map(({ from }) => emblemOn(stretch, nextEmblem(), from))];
  });
}

const hides = ({ sign, at, across, out, size }: WallSign, [x, y, z]: Spot): boolean => {
  const { aside, up, out: before, into } = WALL_WRITING.clears;
  const [dx, dy, dz] = [x - at[0], y - at[1], z - at[2]];
  const away = dx * out[0] + dz * out[2];
  return Math.abs(dx * across[0] + dz * across[2]) < (SCRIPT[sign]!.width * size) / 2 + aside && dy > -up && dy < size + up && away > -into && away < before;
};

export function clearOfWriting(plants: readonly CavePlant[], signs: readonly WallSign[]): CavePlant[] {
  return plants.filter(({ at, along, size }) => {
    const tip: Spot = [at[0] + along[0] * size, at[1] + along[1] * size, at[2] + along[2] * size];
    return !signs.some((sign) => hides(sign, at) || hides(sign, tip));
  });
}
