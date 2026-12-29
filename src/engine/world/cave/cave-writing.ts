/** @central Where the writing stands on the walls of a chamber. From the axis of the hall it feels for the wall on both sides, finds the stretches that no way opens in, gives every message a stretch, and writes a wall in the largest letters that let all of its messages be alike. The messages keep apart and hang at different heights: `heights` says how far up its free room each one stands, taken in turn along a wall. A sign is a small upright frame on the wall; the mesh lays the rock itself under it. */
import { KNITTED, SIGNS } from '../script/lettering.ts';
import { brokenInto, textHeight, typeset, type SetText } from '../script/typeset.ts';
import { TOWER_PHRASES } from '../script/messages.ts';
import { CLUE_CHAMBER, CLUE_MESSAGES } from '../script/clue-messages.ts';
import { CHAMBERS } from './cave-look.ts';
import type { CavePlant, MossTorch } from './cave-life.ts';
import { type CavePlace, type Spot, spotIn } from './cave-plan.ts';
import type { CaveShape } from './cave-shape.ts';

export const WALL_WRITING = {
  from: 1.1,
  to: 6.2,
  every: 0.5,
  feels: 0.2,
  mostWide: 1.32,
  jumps: 1.2,
  leastLetter: 0.42,
  mostLetter: 0.78,
  margin: 1.8,
  mostLines: 3,
  tallest: 3,
  heights: [1, 0, 0.75, 0.2],
  clears: { aside: 0.3, up: 0.4, out: 3.2, into: 1.5 },
} as const;

export const TOWER_WRITING = { from: 1.6, apart: 5.8, letter: [0.5, 1.05], heights: [0, 1.5, 0.5, 1.8], turnedPerRing: 0.55, looksAside: 0.06, tries: 48, aside: 0.8, unevenWall: 0.9, clearOfMoss: 0.5 } as const;

export interface WallSign {
  readonly sign: string;
  readonly at: Spot;
  readonly across: Spot;
  readonly up: Spot;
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

const letterFor = ({ width, lines }: SetText, room: number): number => Math.min(WALL_WRITING.mostLetter, room / width, WALL_WRITING.tallest / textHeight(KNITTED, lines));

const settings = (message: string): readonly SetText[] => Array.from({ length: WALL_WRITING.mostLines }, (_, index) => typeset(KNITTED, brokenInto(KNITTED, message, index + 1)));

function fitted(message: string, room: number): Fitted {
  return settings(message).map((text) => ({ text, letter: letterFor(text, room) })).reduce((best, next) => (next.letter > best.letter - 1e-6 ? next : best));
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

function writtenOn(stretch: Stretch, { message, from, to }: Share, height: number): WallSign[] {
  const middle = (from + to) / 2;
  const { text, letter } = fitted(message, to - from - 2 * WALL_WRITING.margin);
  if (letter < WALL_WRITING.leastLetter) throw new Error(`No wall of the caves has room for "${message}"`);
  const tall = textHeight(KNITTED, text.lines) * letter;
  return setOn(stretch, message, text, letter, middle, WALL_WRITING.from + height * (WALL_WRITING.to - WALL_WRITING.from - tall) + tall - letter);
}

function setOn(stretch: Stretch, message: string, text: SetText, letter: number, middle: number, foot: number): WallSign[] {
  return text.signs.map(({ sign, x, line }): WallSign => {
    const half = (SIGNS[sign]!.width * letter) / 2;
    const along = middle + (x - text.width / 2) * letter + half;
    const { at, across, out } = frameAt(stretch, along, half);
    return { sign, at: [at[0], at[1] + foot - line * KNITTED.line * letter, at[2]], across, up: [0, 1, 0], out, size: letter, phase: along, message };
  });
}

function writeInChamber(shape: CaveShape, name: string, texts: readonly string[]): readonly WallSign[] {
  const place = shape.plan.places.find(({ chamber }) => chamber !== undefined && CHAMBERS[chamber]!.name === name)!;
  const stretches = [1, -1].flatMap((side) => wallStretches(shape, place, side));
  const { heights } = WALL_WRITING;
  return [...sharedOut(texts, stretches)].flatMap(([stretch, shared]) => {
    const walked = texts.filter((message) => shared.includes(message));
    const messages = stretch.isWalkedBackwards ? walked.reverse() : walked;
    return sharesOf(messages, stretch).flatMap((share, index) => writtenOn(stretch, share, heights[index % heights.length]!));
  });
}

function towerWallAt(shape: CaveShape, [x, , z]: Spot, angle: number, up: number): number | undefined {
  const { feels } = WALL_WRITING;
  const y = shape.plan.places.at(-1)!.at[1] + up;
  const [across, away] = [Math.cos(angle), Math.sin(angle)];
  const reach = shape.plan.places.at(-1)!.radius * 1.9;
  for (let metres = 4; metres < reach; metres += feels) {
    const column = shape.column(x + across * metres, z + away * metres);
    if (!column || shape.rock(column, y) > 0) return metres;
  }
  return undefined;
}

function towerStretch(shape: CaveShape, middle: Spot, angle: number, half: number, ups: readonly [number, number]): Stretch | undefined {
  const { every, jumps } = WALL_WRITING;
  const { aside, unevenWall } = TOWER_WRITING;
  const nearest = towerWallAt(shape, middle, angle, (ups[0] + ups[1]) / 2);
  if (nearest === undefined) return undefined;
  const steps = Math.ceil((half + aside) / every);
  const points: WallPoint[] = [];
  let around = angle - (steps * every) / nearest;
  for (let step = 0; step <= 2 * steps; step++) {
    const reached = [ups[0], (ups[0] + ups[1]) / 2, ups[1]].map((up) => towerWallAt(shape, middle, around, up));
    if (reached.some((metres) => metres === undefined)) return undefined;
    const [foot, metres, top] = reached as [number, number, number];
    if (Math.max(foot, metres, top) - Math.min(foot, metres, top) > unevenWall) return undefined;
    const [x, z] = [middle[0] + Math.cos(around) * metres, middle[2] + Math.sin(around) * metres];
    const last = points.at(-1);
    const moved = last ? Math.hypot(x - last.x, z - last.z) : 0;
    if (moved > jumps) return undefined;
    points.push({ x, z, along: (last?.along ?? 0) + moved });
    around += every / metres;
  }
  return { points, floor: middle[1], isWalkedBackwards: false };
}

const isCrowded = (signs: readonly WallSign[]): boolean =>
  signs.slice(1).some((sign, index) => {
    const before = signs[index]!;
    return sign.at[1] === before.at[1] && Math.hypot(sign.at[0] - before.at[0], sign.at[2] - before.at[2]) < ((SIGNS[sign.sign]!.width + SIGNS[before.sign]!.width) / 2) * sign.size;
  });

export function writeUpTower(shape: CaveShape): readonly WallSign[] {
  const { from, apart, letter: [least, most], heights, turnedPerRing, looksAside, tries } = TOWER_WRITING;
  const middle = shape.plan.places.at(-1)!.at;
  return TOWER_PHRASES.flatMap((phrases, ring) =>
    phrases.flatMap((message, index): WallSign[] => {
      const letter = least + ((most - least) * ring) / (TOWER_PHRASES.length - 1);
      const text = settings(message).at(-1)!;
      const tall = textHeight(KNITTED, text.lines) * letter;
      const foot = from + ring * apart + heights[index % heights.length]!;
      const wanted = ring * turnedPerRing + (index / phrases.length) * 2 * Math.PI;
      for (let attempt = 0; attempt < tries; attempt++) {
        const angle = wanted + Math.ceil(attempt / 2) * (attempt % 2 ? 1 : -1) * looksAside;
        const stretch = towerStretch(shape, middle, angle, (text.width * letter) / 2, [foot, foot + tall]);
        const set = stretch && setOn(stretch, message, text, letter, lengthOf(stretch) / 2, foot + tall - letter);
        if (set && !isCrowded(set)) return set;
      }
      throw new Error(`No wall of the tower has room for "${message}"`);
    }),
  );
}

export const writeInHallway = (shape: CaveShape): readonly WallSign[] => writeInChamber(shape, CLUE_CHAMBER, [CLUE_MESSAGES.notToForget]);

const along = (way: Spot, x: number, y: number, z: number): number => way[0] * x + way[1] * y + way[2] * z;

export const hides = ({ sign, at, across, up, out, size }: WallSign, [x, y, z]: Spot): boolean => {
  const { aside, up: over, out: before, into } = WALL_WRITING.clears;
  const [dx, dy, dz] = [x - at[0], y - at[1], z - at[2]];
  const [above, away] = [along(up, dx, dy, dz), along(out, dx, dy, dz)];
  return Math.abs(along(across, dx, dy, dz)) < (SIGNS[sign]!.width * size) / 2 + aside && above > -over && above < size + over && away > -into && away < before;
};

const SIGN_CELL_METRES = 4;
const NO_SIGNS: readonly WallSign[] = [];
const cellOf = (metres: number): number => Math.floor(metres / SIGN_CELL_METRES);
const cellName = (x: number, y: number, z: number): string => `${x} ${y} ${z}`;

export function hidingReach({ sign, size }: WallSign): number {
  const { aside, up: over, out: before, into } = WALL_WRITING.clears;
  return Math.hypot((SIGNS[sign]!.width * size) / 2 + aside, size + over, Math.max(before, into));
}

export function signsBy(signs: readonly WallSign[]): (spot: Spot) => readonly WallSign[] {
  const cells = new Map<string, WallSign[]>();
  for (const sign of signs) {
    const reach = hidingReach(sign);
    const [low, high] = [sign.at.map((metres) => cellOf(metres - reach)), sign.at.map((metres) => cellOf(metres + reach))];
    for (let x = low[0]!; x <= high[0]!; x++) {
      for (let y = low[1]!; y <= high[1]!; y++) {
        for (let z = low[2]!; z <= high[2]!; z++) {
          const name = cellName(x, y, z);
          const held = cells.get(name);
          if (held) held.push(sign);
          else cells.set(name, [sign]);
        }
      }
    }
  }
  return ([x, y, z]) => cells.get(cellName(cellOf(x), cellOf(y), cellOf(z))) ?? NO_SIGNS;
}

export function clearOfWriting(plants: readonly CavePlant[], signs: readonly WallSign[]): CavePlant[] {
  const near = signsBy(signs);
  const isHidden = (spot: Spot): boolean => near(spot).some((sign) => hides(sign, spot));
  return plants.filter(({ at, along: grows, size }) => !isHidden(at) && !isHidden([at[0] + grows[0] * size, at[1] + grows[1] * size, at[2] + grows[2] * size]));
}

export function mossBesideWriting(moss: readonly MossTorch[], signs: readonly WallSign[]): MossTorch[] {
  const { clearOfMoss } = TOWER_WRITING;
  const phrases = new Set(TOWER_PHRASES.flat());
  const tower = signs.filter(({ message }) => phrases.has(message));
  return moss.filter(({ at, reach }) => reach === 0 || !tower.some(({ at: foot, size }) => Math.hypot(at[0] - foot[0], at[1] - foot[1] - size / 2, at[2] - foot[2]) < reach + size / 2 + clearOfMoss));
}
