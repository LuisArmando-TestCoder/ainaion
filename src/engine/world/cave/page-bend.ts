/** @central How the paper of the magic book bends, seen from its foot: the spine stands at the middle and a page runs out from it. Every sheet is one chain of straight pieces between the same knots, and paper, ink and fingers all follow that chain, so ink never sinks into its page and a finger never leaves it. `leavesBent` keeps the leaves in flight a hair apart in the order they lie, so none cuts through another or through the pages at rest. PAGE_BEND holds the measures; a share runs from 0 on the right to 1 on the left. */
import { BOOK } from './book-measures.ts';

export const PAGE_BEND = {
  knots: 28,
  crowdsTheSpine: 1.7,
  openAngle: 0.1,
  bend: 1.05,
  falls: 6,
  lag: 0.55,
  apart: 0.0016,
  partsBy: 0.12,
} as const;

export const CURVE_FLOATS = 4;
export type EdgeWay = 'trails' | 'leads';
export type Curve = Float32Array<ArrayBuffer>;

export interface Leaf {
  readonly flown: number;
  readonly edge: EdgeWay;
}

export interface PagePoint {
  readonly out: number;
  readonly high: number;
  readonly angle: number;
}

const { knots: KNOTS, crowdsTheSpine } = PAGE_BEND;
const eased = (value: number, from = 0, to = 1): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export const knotAt = (knot: number): number => (knot / KNOTS) ** crowdsTheSpine;
export const knotBefore = (share: number): number => Math.min(KNOTS - 1, Math.floor(KNOTS * share ** (1 / crowdsTheSpine)));
export const PAGE_KNOTS: readonly number[] = Array.from({ length: KNOTS + 1 }, (_, knot) => knotAt(knot));

export function restingAngle(share: number, deep: number, open: number): number {
  const steeper = deep * PAGE_BEND.bend * open * Math.max(1 - share, 0) ** PAGE_BEND.falls;
  return Math.PI / 2 + (PAGE_BEND.openAngle - Math.PI / 2) * open + steeper;
}

export function flownAt(share: number, { flown, edge }: Leaf): number {
  const behind = edge === 'trails' ? share : 1 - share;
  return eased(flown * (1 + PAGE_BEND.lag) - PAGE_BEND.lag * behind);
}

function curveOf(start: number, angleAt: (share: number) => number, liftAt: (share: number) => number = () => 0): Curve {
  const curve = new Float32Array((KNOTS + 1) * CURVE_FLOATS);
  let [out, high] = [start, 0];
  PAGE_KNOTS.forEach((share, knot) => {
    if (knot > 0) {
      const before = PAGE_KNOTS[knot - 1]!;
      const middle = angleAt((before + share) / 2);
      out += Math.cos(middle) * (share - before) * BOOK.page.wide;
      high += Math.sin(middle) * (share - before) * BOOK.page.wide;
    }
    const angle = angleAt(share);
    const lift = liftAt(share);
    curve.set([out - Math.sin(angle) * lift, high + Math.cos(angle) * lift, Math.cos(angle), Math.sin(angle)], knot * CURVE_FLOATS);
  });
  return curve;
}

export const coverCurve = (open: number): Curve => curveOf(BOOK.thick, (share) => restingAngle(share, 0, open));
export const topCurve = (open: number): Curve => curveOf(0, (share) => restingAngle(share, 1, open));

export function leavesBent(leaves: readonly Leaf[], open: number): readonly Curve[] {
  return leaves.map((leaf, index) => {
    const share = (at: number): number => flownAt(at, leaf);
    const angle = (at: number): number => {
      const resting = restingAngle(at, 1, open);
      return resting + (Math.PI - 2 * resting) * share(at);
    };
    const lift = (at: number): number => ((leaves.length - index) * (1 - share(at)) - (index + 1) * share(at)) * PAGE_BEND.apart * eased(at, 0, PAGE_BEND.partsBy);
    return curveOf(0, angle, lift);
  });
}

export function pagePoint(curve: Curve, share: number): PagePoint {
  const knot = knotBefore(share);
  const along = (share - knotAt(knot)) / (knotAt(knot + 1) - knotAt(knot));
  const at = (float: number): number => curve[knot * CURVE_FLOATS + float]! * (1 - along) + curve[(knot + 1) * CURVE_FLOATS + float]! * along;
  return { out: at(0), high: at(1), angle: Math.atan2(at(3), at(2)) };
}

export const paintsLast = ({ flown }: Leaf, index: number): number => (flown < 0.5 ? -1 - index : index);
