/** @central Between the controls and the magic book: which short help to show, when the floating book is near enough to take and where it then is in the world, how the eye comes over the reader's head to the open page, and how the row of the carried book glides between steps. BOOK_PLAY holds the distances, the times and the reading eye. */
import { floatingBook } from '../engine/gpu/index.ts';
import { BOOK_ROW } from '../engine/life/index.ts';
import type { CameraPose } from '../engine/camera/index.ts';
import { add, cross, distanceBetween, mix, normalize, rotateAround, rotateByQuaternion, scale, smoothstep, sub, turnToBasis, type Vec3 } from '../engine/math/index.ts';
import type { BookCarrying, BookFound, BookStage } from '../engine/physics/index.ts';
import { HELD_BOOK_ROW, type CaveSpace } from '../engine/world/index.ts';
import type { Layout } from './in-between.ts';

export const BOOK_PLAY = {
  reach: 3.4,
  shownFor: 10,
  eye: { aside: 0.03, up: 0.45, back: 0.09 },
  overTheHead: 0.35,
  fieldOfView: 0.92,
  comes: [0.1, 0.9],
  turnsAtMost: [1.1, 0.75],
  zooms: [0.6, 1.25],
  ownBody: [0.25, 0.75],
} as const;

const { floats, sheet, flying, edge, firstChapters, lastChapters, bound, shown } = HELD_BOOK_ROW;
export const BOOK_GLIDES = {
  floating: { stride: BOOK_ROW.floats, farthestMove: 0.5, sameWhile: { named: [BOOK_ROW.sheet, BOOK_ROW.flying], from: BOOK_ROW.sheet, to: BOOK_ROW.floats } },
  held: { stride: floats, turnsAt: 0, farthestMove: 2, sameWhile: { named: [sheet, flying, edge, firstChapters, lastChapters, bound, shown], from: sheet, to: floats } },
} as const satisfies Record<string, Layout>;

export type BookHelp = 'none' | 'take' | 'gather' | 'open' | 'unfold' | 'read' | 'leaf' | 'shut' | 'remember';

export interface BookScene {
  readonly stage: BookStage;
  readonly hasBook: boolean;
  readonly chapters: number;
  readonly hasLeaves: boolean;
  readonly near: 'book' | 'page' | 'nothing';
  readonly isFree: boolean;
}

export interface BookHint {
  readonly step: (scene: BookScene, seconds: number) => BookHelp;
}

const HELP_WITH_BOOK: Partial<Readonly<Record<BookStage, BookHelp>>> = { hip: 'open', hand: 'open', reading: 'read' };
const HELP_WITH_PAGES: Partial<Readonly<Record<BookStage, BookHelp>>> = { hip: 'unfold', hand: 'unfold', reading: 'leaf' };
const HELP_NEAR = { book: 'take', page: 'gather' } as const;

export function createBookHint(): BookHint {
  const spent = { none: 0, take: 0, gather: 0, open: 0, unfold: 0, read: 0, leaf: 0, shut: 0, remember: 0 };
  let known = 0;
  return {
    step: ({ stage, hasBook, chapters, hasLeaves, near, isFree }, seconds) => {
      if (chapters > known) [spent.open, spent.unfold] = [0, 0];
      known = chapters;
      if (!isFree) return 'none';
      if (near !== 'nothing' && stage !== 'reading' && stage !== 'taking') return HELP_NEAR[near];
      const help = stage === 'reading' && !hasLeaves ? 'shut' : ((hasBook ? HELP_WITH_BOOK : HELP_WITH_PAGES)[stage] ?? 'none');
      if (help === 'none') return help;
      spent[help] += seconds;
      return spent[help] < BOOK_PLAY.shownFor ? help : 'none';
    },
  };
}

type Placing = Pick<CaveSpace, 'worldOf'>;
const homeOf = (row: Float32Array): Vec3 => [row[BOOK_ROW.at]!, row[BOOK_ROW.at + 1]!, row[BOOK_ROW.at + 2]!];

export const isBookNear = (row: Float32Array, being: Vec3, { worldOf }: Placing): boolean => distanceBetween(worldOf(homeOf(row)), being) < BOOK_PLAY.reach;

export function bookFound(row: Float32Array, { worldOf }: Placing): BookFound {
  const { at, turn, scale: size, open, sheet: lies } = floatingBook(row);
  const origin = worldOf(at);
  const [x, y, z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((axis) => normalize(sub(worldOf(add(at, rotateByQuaternion(turn, axis))), origin))) as [Vec3, Vec3, Vec3];
  return { pose: { at: origin, turn: turnToBasis(x, y, z), size }, open, sheet: lies };
}

export const readingShare = (carried: number): number => smoothstep(...BOOK_PLAY.comes, carried - 1);

export interface Reader {
  readonly position: Vec3;
  readonly forward: Vec3;
}

export interface ReadingLook {
  readonly turned: readonly [around: number, up: number];
  readonly zoom: number;
}

export interface ReadingEye {
  readonly view: (pose: CameraPose, book: Pick<BookCarrying, 'carried' | 'placed'>, reader: Reader, look: ReadingLook) => CameraPose;
  readonly ownBodyShown: (shown: number) => number;
  readonly isHere: () => boolean;
}

export function createReadingEye(): ReadingEye {
  let share = 0;
  let turned: readonly [number, number] = [0, 0];
  let zoomBefore = 1;
  const held = (value: number, most: number): number => Math.max(-most, Math.min(most, value));
  return {
    isHere: () => share > 0,
    ownBodyShown: (shown) => Math.max(shown, smoothstep(...BOOK_PLAY.ownBody, share)),
    view: (pose, book, { position, forward }, look) => {
      const before = share;
      share = readingShare(book.carried());
      if (share <= 0) return pose;
      if (before <= 0) [turned, zoomBefore] = [[0, 0], look.zoom];
      const { eye, overTheHead, turnsAtMost, zooms, fieldOfView } = BOOK_PLAY;
      turned = [held(turned[0] + look.turned[0], turnsAtMost[0]), held(turned[1] + look.turned[1], turnsAtMost[1])];
      const up = normalize(position);
      const toRight = cross(forward, up);
      const target = book.placed().at;
      const away = sub(add(scale(up, eye.up), scale(toRight, eye.aside)), scale(forward, eye.back));
      const pitched = rotateAround(away, toRight, -turned[1]);
      const farther = Math.max(zooms[0], Math.min(zooms[1], look.zoom / zoomBefore));
      const read = add(target, scale(rotateAround(pitched, up, turned[0]), farther));
      return { eye: add(mix(pose.eye, read, share), scale(up, overTheHead * Math.sin(Math.PI * share))), target: mix(pose.target, target, share), up: normalize(mix(pose.up, normalize(add(up, scale(forward, 1))), share)), fieldOfView: pose.fieldOfView + (fieldOfView - pose.fieldOfView) * share };
    },
  };
}
