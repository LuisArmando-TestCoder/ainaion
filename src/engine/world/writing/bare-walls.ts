/** @central Writes a text wherever a wall has room for it. It knows no place by name. A WallContext answers what any place can answer: whether a point is solid, whether something else already has it, and where people stand. From those places it looks round, and where the wall ahead is whole, even, bare and open before it, over the whole text and its margin, and nothing stands between the reader and any corner of the text, it is laid, every letter on the wall as it runs there. WritingRules hold all measures; `rulesWith` changes the ones a place wants otherwise. The same context, rules and seed always give the same writings, and writings keep `apart`. A place that has no such wall stays without. Whoever sets something down later asks `isBefore`, and leaves the writing free. */
import { add, distanceBetween, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { WallSign } from '../script/wall-sign.ts';
import { hash3 } from '../noise.ts';
import { KNITTED, SIGNS } from '../script/lettering.ts';
import { brokenInto, type SetText, textHeight, typeset } from '../script/typeset.ts';
import { FULL_TURN } from '../turns.ts';

export interface WallContext {
  readonly isSolid: (spot: Vec3) => boolean;
  readonly isTaken: (spot: Vec3) => boolean;
  readonly readers: readonly Vec3[];
  readonly isMirrored: boolean;
}

export const WRITING_RULES = {
  letters: [0.42, 0.32, 0.24],
  widest: 4,
  mostLines: 4,
  foot: [1.4, 1.1, 1.9],
  eye: 1.6,
  margin: 0.35,
  clear: 2,
  within: [2.2, 14],
  uneven: 0.35,
  slant: 0.12,
  feels: 0.2,
  every: 0.45,
  bearings: 12,
  proud: 0.03,
  most: 1,
  apart: 30,
  seed: 1,
} as const;

type Loosened<Value> = Value extends readonly number[] ? readonly number[] : number;
export type WritingRules = { readonly [Rule in keyof typeof WRITING_RULES]: Loosened<(typeof WRITING_RULES)[Rule]> };

export const rulesWith = (own: Partial<WritingRules>): WritingRules => ({ ...WRITING_RULES, ...own });

export interface Writing {
  readonly signs: readonly WallSign[];
  readonly centre: Vec3;
  readonly out: Vec3;
  readonly across: Vec3;
  readonly wide: number;
  readonly tall: number;
  readonly readFrom: Vec3;
}

interface Lettered {
  readonly text: SetText;
  readonly letter: number;
  readonly wide: number;
  readonly tall: number;
}

interface Panel {
  readonly centre: Vec3;
  readonly out: Vec3;
  readonly across: Vec3;
}

type DepthAt = (aside: number, over: number) => number | undefined;

const UP: Vec3 = [0, 1, 0];
const HALVINGS = 10;
const LOOKS_ASIDE = 0.25;

const headingOut = (angle: number): Vec3 => [-Math.cos(angle), 0, -Math.sin(angle)];
const rightOf = ([x, , z]: Vec3, isMirrored: boolean): Vec3 => (isMirrored ? [-z, 0, x] : [z, 0, -x]);
const panelAt = (centre: Vec3, out: Vec3, isMirrored: boolean): Panel => ({ centre, out, across: rightOf(out, isMirrored) });
const spotOn = ({ centre, out, across }: Panel, aside: number, over: number, before: number): Vec3 => add(centre, add(scale(across, aside), add(scale(UP, over), scale(out, before))));

function metresToWall({ isSolid }: WallContext, from: Vec3, way: Vec3, farthest: number, feels: number): number | undefined {
  const isWallAt = (metres: number): boolean => isSolid(add(from, scale(way, metres)));
  if (isWallAt(0)) return undefined;
  for (let metres = feels; metres <= farthest; metres += feels) {
    if (!isWallAt(metres)) continue;
    let [open, shut] = [metres - feels, metres];
    for (let halving = 0; halving < HALVINGS; halving++) {
      const middle = (open + shut) / 2;
      if (isWallAt(middle)) shut = middle;
      else open = middle;
    }
    return shut;
  }
  return undefined;
}

const spread = (half: number, every: number): readonly number[] => {
  const count = Math.max(2, Math.ceil((2 * half) / every));
  return Array.from({ length: count + 1 }, (_, step) => half * ((2 * step) / count - 1));
};

function letteredFor(message: string, { letters, widest, mostLines }: WritingRules): readonly Lettered[] {
  const settings = Array.from({ length: mostLines }, (_, index) => typeset(KNITTED, brokenInto(KNITTED, message, index + 1)));
  return letters.flatMap((letter): readonly Lettered[] => {
    const text = settings.find(({ width }) => width * letter <= widest);
    return text ? [{ text, letter, wide: text.width * letter, tall: textHeight(KNITTED, text.lines) * letter }] : [];
  });
}

function depthsBefore(context: WallContext, panel: Panel, { clear, uneven, feels }: WritingRules): DepthAt {
  const into = scale(panel.out, -1);
  return (aside, over) => {
    const metres = metresToWall(context, spotOn(panel, aside, over, clear), into, clear + uneven, feels);
    return metres === undefined || metres < clear - uneven ? undefined : metres - clear;
  };
}

function facingWall(context: WallContext, panel: Panel, { wide }: Lettered, rules: WritingRules): Panel | undefined {
  const depthAt = depthsBefore(context, panel, { ...rules, uneven: rules.clear * 0.9 });
  const [left, right] = [depthAt(-wide / 2, 0), depthAt(wide / 2, 0)];
  if (left === undefined || right === undefined) return undefined;
  const turn = Math.atan2(right - left, wide);
  const out = add(scale(panel.out, Math.cos(turn)), scale(panel.across, Math.sin(turn)));
  const metres = metresToWall(context, add(panel.centre, scale(out, rules.clear)), scale(out, -1), 2 * rules.clear, rules.feels);
  return metres === undefined ? undefined : panelAt(add(panel.centre, scale(out, rules.clear - metres)), out, context.isMirrored);
}

function isBare(context: WallContext, panel: Panel, depthAt: DepthAt, { wide, tall }: Lettered, { margin, every, slant }: WritingRules): boolean {
  const asides = spread(wide / 2 + margin, every);
  const [left, right] = [depthAt(-wide / 2, 0), depthAt(wide / 2, 0)];
  if (left === undefined || right === undefined || Math.abs(right - left) > slant * wide) return false;
  return spread(tall / 2 + margin, every).every((over) => asides.every((aside) => {
    const depth = depthAt(aside, over);
    return depth !== undefined && !context.isTaken(spotOn(panel, aside, over, -depth));
  }));
}

function isSeenFrom(context: WallContext, readFrom: Vec3, panel: Panel, { wide, tall }: Lettered, { uneven, feels }: WritingRules): boolean {
  return spread(tall / 2, tall).every((over) => spread(wide / 2, wide / 4).every((aside) => {
    const way = sub(spotOn(panel, aside, over, 0), readFrom);
    return metresToWall(context, readFrom, normalize(way), Math.hypot(...way) - 2 * uneven - feels, feels) === undefined;
  }));
}

function laid(message: string, readFrom: Vec3, panel: Panel, depthAt: DepthAt, { text, letter, wide, tall }: Lettered, { isMirrored }: WallContext, { proud }: WritingRules): Writing {
  const signs = text.signs.map(({ sign, x, line }): WallSign => {
    const aside = (x - text.width / 2 + SIGNS[sign]!.width / 2) * letter;
    const foot = tall / 2 - letter - line * KNITTED.line * letter;
    const depthBeside = (metres: number): number => depthAt(aside + metres, foot + letter / 2) ?? 0;
    const turn = Math.atan2(depthBeside(LOOKS_ASIDE) - depthBeside(-LOOKS_ASIDE), 2 * LOOKS_ASIDE);
    const out = add(scale(panel.out, Math.cos(turn)), scale(panel.across, Math.sin(turn)));
    return { sign, at: spotOn(panel, aside, foot, proud - depthBeside(0)), across: rightOf(out, isMirrored), up: UP, out, size: letter, phase: aside, message };
  });
  return { signs, ...panel, wide, tall, readFrom };
}

function writtenAhead(message: string, context: WallContext, texts: readonly Lettered[], reader: Vec3, bearing: number, rules: WritingRules): Writing | undefined {
  const { eye, within: [nearest, farthest], feels, foot, clear } = rules;
  const out = headingOut(bearing);
  const readFrom = add(reader, scale(UP, eye));
  const metres = metresToWall(context, readFrom, scale(out, -1), farthest!, feels);
  if (metres === undefined || metres < Math.max(nearest!, clear)) return undefined;
  const wall = add(reader, scale(out, -metres));
  for (const text of texts) for (const height of foot) {
    const middle = add(wall, scale(UP, height + text.tall / 2));
    const panel = facingWall(context, panelAt(middle, out, context.isMirrored), text, rules);
    if (!panel) continue;
    const depthAt = depthsBefore(context, panel, rules);
    if (isBare(context, panel, depthAt, text, rules) && isSeenFrom(context, readFrom, panel, text, rules)) return laid(message, readFrom, panel, depthAt, text, context, rules);
  }
  return undefined;
}

export function writeOnBareWalls(message: string, context: WallContext, rules: WritingRules = WRITING_RULES): readonly Writing[] {
  const { bearings, most, apart, seed } = rules;
  const texts = letteredFor(message, rules);
  const looks = context.readers.flatMap((reader, index) => Array.from({ length: bearings }, (_, turn) => ({ reader, bearing: (turn / bearings) * FULL_TURN, order: hash3(index, turn, 0, seed) })));
  const written: Writing[] = [];
  for (const { reader, bearing } of looks.sort((one, other) => one.order - other.order)) {
    if (written.length >= most) break;
    const found = writtenAhead(message, context, texts, reader, bearing, rules);
    if (found && written.every(({ centre }) => distanceBetween(centre, found.centre) > apart)) written.push(found);
  }
  return written;
}

export function isBefore({ centre, out, across, wide, tall }: Writing, spot: Vec3, clears: { readonly margin: number; readonly before: number }): boolean {
  const from: Vec3 = [spot[0] - centre[0], spot[1] - centre[1], spot[2] - centre[2]];
  const [aside, away] = [across, out].map((way) => from[0] * way[0] + from[2] * way[2]) as [number, number];
  return Math.abs(aside) < wide / 2 + clears.margin && Math.abs(from[1]) < tall / 2 + clears.margin && Math.abs(away) < clears.before;
}

export const besideSigns = (signs: readonly WallSign[], metres: number): WallContext['isTaken'] => (spot) => signs.some(({ at, size }) => distanceBetween(at, spot) < size + metres);
