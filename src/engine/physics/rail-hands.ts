/** @central Hands on whatever is as high as a rail: a balustrade, a parapet, a low wall, a table of rock. A hand laid flat against the side of such a thing has nothing to hold, so where a level top lies within easy reach the palm goes onto that top instead, a little in from the near edge, or on the middle of a narrow one. Whoever stands there, or walks squarely up to it, keeps both hands where they are until the arm can no longer hold them; whoever walks along strokes the top, and the hand stays where it was when he stops. A rail he walks up to is seen before he reaches it, and judged from where he will stop. It asks only what is solid, so it knows no kind of rail. The closer the rail stands beside him, the farther ahead the hand lies, so the elbow has room. One look a step on each side finds the rail, and the way that found it is asked first the next time. RAIL_HANDS holds the measures of a grown person; `createRailHands` takes any others, and the build of the body. */
import { standingFrame } from '../anim/dodging.ts';
import type { Wall } from '../body/arm-joints.ts';
import { type Build, FIGURE, SIDES, sideSign, type Side } from '../body/anatomy.ts';
import type { Loosened } from '../math/loosened.ts';
import { add, distanceBetween, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { SurfacePoint } from './surface.ts';
import type { Feeling, TouchSource, TouchWish } from './touching.ts';
import { WALL_ROOM } from './walker.ts';

const DEGREE = Math.PI / 180;

export const RAIL_HANDS = {
  tops: [0.92, 1.28],
  face: { height: 0.7, within: 0.62 },
  ways: [0, 90, 45],
  insets: [0.08, 0.05, 0.025],
  spansOver: 1.6,
  looksFromOver: 0.1,
  level: 0.85,
  reach: { takes: 0.54, keeps: 0.58 },
  inward: 0.14,
  behind: 0.12,
  leads: { least: 0.14, most: 0.34, arm: 0.42 },
  square: 0.8,
  sees: { slowest: 0.3, within: 0.42 },
  strokes: { startsAbove: 0.3, endsBelow: 0.15 },
  fastest: 2.3,
  stillThere: 0.05,
  fingers: { onward: 0.9, across: 0.45 },
  press: { resting: 0.45, stroking: 0.08 },
} as const;

export type RailHandsMeasures = Loosened<typeof RAIL_HANDS>;

interface RailHand {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly across: Vec3;
  readonly face: Wall;
  readonly away: number;
  readonly isStroking: boolean;
}

interface Looking {
  readonly way: number;
  readonly away: number;
  readonly hand: RailHand | null;
}

interface Reacher {
  readonly measures: RailHandsMeasures;
  readonly build: Build;
}

type EachSide<Value> = Readonly<Record<Side, Value>>;

const IDLE: EachSide<Looking> = { L: { way: 0, away: Infinity, hand: null }, R: { way: 0, away: Infinity, hand: null } };

function yetToWalk({ sees }: RailHandsMeasures, { walker }: Feeling, at: Vec3): number {
  if (walker.blocked || walker.speed < sees.slowest) return 0;
  return Math.max(0, Math.min(walker.speed * sees.within, dot(sub(at, walker.position), walker.forward) - WALL_ROOM.ahead));
}

function isInReach({ measures, build }: Reacher, feeling: Feeling, side: Side, { at, normal, across }: Pick<RailHand, 'at' | 'normal' | 'across'>, most: number): boolean {
  const { walker, wristFor } = feeling;
  const { up, right } = standingFrame(walker.position, walker.forward);
  const [, high] = build.rest[`shoulder${side}`];
  const stands = add(walker.position, scale(walker.forward, yetToWalk(measures, feeling, at)));
  const shoulder = add(stands, add(scale(up, high), scale(right, sideSign(side) * build.limb.shoulderHalfWidth)));
  const away = sub(at, shoulder);
  if (dot(away, right) * sideSign(side) < -measures.inward || dot(away, walker.forward) < -measures.behind) return false;
  return distanceBetween(shoulder, wristFor({ at, normal, fingers: across }, 'grip')) < most;
}

function topBehind({ tops: [lowest, highest], insets, spansOver, looksFromOver, level }: RailHandsMeasures, { walker, feel }: Feeling, face: SurfacePoint): Pick<RailHand, 'at' | 'normal' | 'across'> | null {
  const { up } = standingFrame(walker.position, walker.forward);
  const across = normalize(tangentPart(scale(face.normal, -1), up));
  const over = highest + looksFromOver;
  const above = add(face.at, scale(up, over - dot(sub(face.at, walker.position), up)));
  const topAt = (inset: number): SurfacePoint | null => {
    const top = feel(add(above, scale(across, inset)), scale(up, -1), over - lowest);
    return top && top.gap > looksFromOver && dot(top.normal, up) > level ? top : null;
  };
  const inset = insets.find((metres) => topAt(metres * spansOver) !== null) ?? insets.at(-1)!;
  const top = topAt(inset);
  return top && { at: top.at, normal: top.normal, across };
}

const leadsBeside = ({ leads: { least, most, arm } }: RailHandsMeasures, away: number): number => Math.max(least, Math.min(most, Math.sqrt(Math.max(0, arm ** 2 - away ** 2))));

function railToward(by: Reacher, feeling: Feeling, side: Side, degrees: number, away: number, most: number): Omit<RailHand, 'isStroking'> | null {
  const { walker, feel } = feeling;
  const { measures: { face, sees, level }, build } = by;
  const { up, right } = standingFrame(walker.position, walker.forward);
  const [ahead, aside] = [Math.cos(degrees * DEGREE), Math.sin(degrees * DEGREE)];
  const outward = scale(right, sideSign(side));
  const from = add(walker.position, add(scale(up, face.height), add(scale(outward, build.limb.shoulderHalfWidth), scale(walker.forward, leadsBeside(by.measures, away) * aside))));
  const comes = Math.max(0, walker.speed) * sees.within * ahead;
  const met = feel(from, add(scale(walker.forward, ahead), scale(outward, aside)), face.within + comes);
  if (!met || Math.abs(dot(met.normal, up)) > level) return null;
  const rail = topBehind(by.measures, feeling, met);
  if (!rail || !isInReach(by, feeling, side, rail, most)) return null;
  const drop = build.rest[`shoulder${side}`][1] - dot(sub(rail.at, walker.position), up);
  return { ...rail, face: { at: met.at, normal: scale(rail.across, -1) }, away: Math.hypot(drop, dot(sub(rail.at, from), rail.across)) };
}

function whereItLies({ held, walker }: Feeling, side: Side, before: RailHand): RailHand {
  const touch = held(`hand${side}`);
  const { up } = standingFrame(walker.position, walker.forward);
  const lies = touch !== null && touch.purpose === 'stroke' && dot(touch.normal, up) > 0 && touch.share >= 1 && !touch.isStepping;
  return { ...before, ...(lies ? { at: touch.at, normal: touch.normal } : {}), isStroking: false };
}

function isStillThere({ stillThere }: RailHandsMeasures, { feel }: Feeling, { at, normal }: RailHand): boolean {
  return feel(add(at, scale(normal, stillThere)), scale(normal, -1), 2 * stillThere) !== null;
}

function lookNext(by: Reacher, feeling: Feeling, side: Side, { way, away, hand }: Looking): Looking {
  const { walker, isFree } = feeling;
  const { ways, reach, strokes, fastest, sees, square } = by.measures;
  const speed = Math.abs(walker.speed);
  if (!isFree(`hand${side}`) || speed > fastest) return { way, away, hand: null };
  const isAlong = ways[way]! > 0;
  const isPassing = ({ across }: Pick<RailHand, 'across'>): boolean => !isAlong && speed > strokes.startsAbove && dot(across, walker.forward) < square;
  const isStroking = isAlong && speed > (hand?.isStroking ? strokes.endsBelow : strokes.startsAbove);
  if (hand && !isStroking && !isPassing(hand)) {
    const lying = hand.isStroking ? whereItLies(feeling, side, hand) : hand;
    if (isInReach(by, feeling, side, lying, reach.keeps) && isStillThere(by.measures, feeling, lying)) return { way, away, hand: lying };
  }
  const found = walker.speed < -sees.slowest ? null : railToward(by, feeling, side, ways[way]!, away, hand ? reach.keeps : reach.takes);
  return found && !isPassing(found) ? { way, away: found.away, hand: { ...found, isStroking } } : { way: (way + 1) % ways.length, away, hand: null };
}

export function createRailHands(measures: RailHandsMeasures = RAIL_HANDS, build: Build = FIGURE): TouchSource {
  let looking = IDLE;
  const wishFor = (side: Side, { at, normal, across, face, isStroking }: RailHand, forward: Vec3): TouchWish => {
    const { fingers: { onward, across: inward }, press } = measures;
    const fingers = isStroking ? normalize(add(scale(forward, onward), scale(across, inward))) : across;
    return { limb: `hand${side}`, at, normal, fingers, face, purpose: isStroking ? 'stroke' : 'grip', press: isStroking ? press.stroking : press.resting };
  };
  return {
    wishes: (feeling) => {
      looking = { L: lookNext({ measures, build }, feeling, 'L', looking.L), R: lookNext({ measures, build }, feeling, 'R', looking.R) };
      return SIDES.flatMap((side) => {
        const { hand } = looking[side];
        return hand ? [wishFor(side, hand, feeling.walker.forward)] : [];
      });
    },
    carry: () => {
      looking = IDLE;
    },
    keep: () => {
      const kept = looking;
      return () => {
        looking = kept;
      };
    },
  };
}
