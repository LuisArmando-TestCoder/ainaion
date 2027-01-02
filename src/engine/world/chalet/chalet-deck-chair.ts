/** @central The deck chair, built as the real one folds. Two frames of timber cross and turn on a bolt: the long one goes from its foot in front up to the head, the short one from its foot behind up to the knees. A third, the prop, turns on the long one and its bar drops into one of the notches of the short one. `standsAt` works out from the lengths of the timber alone how the chair stands for any notch, so a change of a length or a notch moves everything with it and nothing can be drawn that would not fit together. The canvas is slung from the head rail to the knee rail (mappings/geometry/hung-cloth.ts); the same line is drawn, holds the pillow and seats whoever lies in it. */
import { type Flat2, hungCloth, onHungCloth } from '../../mappings/geometry/index.ts';
import { takesSitter } from '../../mappings/levels/index.ts';
import { boxOf } from './chalet-measures.ts';
import type { FinishName } from './chalet-finishes.ts';
import { type Block, type Cloth, cushion, type PieceMade, type Rod, rod, type Solid } from './chalet-solids.ts';

export const DECK_CHAIR = {
  long: { foot: 0.389, head: 0.951, hinge: 0.54 },
  short: { foot: 0.918, knees: 0.365, notches: [0.65, 0.7, 0.75, 0.8] },
  prop: 0.676,
  stands: 1,
  timber: { deep: 0.05, thick: 0.028, round: 0.006 },
  tooth: { tall: 0.018, slot: 0.03, past: 0.045 },
  rail: 0.021,
  propBar: 0.012,
  bolt: { thick: 0.011, past: 0.005 },
  play: 0.003,
  canvas: { wide: 0.45, thick: 0.004, long: 1.37, hollow: 0.03, wraps: 8, bears: [[0, 0.3], [0.3, 0.7], [0.5, 1.5], [0.66, 2.4], [0.8, 0.7], [1, 0.5]] },
  sits: { at: 0.1, sinks: 0.012, fromFront: 0.37, uprighter: 1.3 },
  pillow: { from: 0.12, half: [0.085, 0.032, 0.17], puffs: 0.4, tapes: { aside: 0.11, wide: 0.018, over: 1.2, hangs: 0.09 } },
} as const;

const D = DECK_CHAIR;
const INNER = D.canvas.wide / 2 + 0.01 + D.timber.thick / 2;
const OUTER = INNER + D.timber.thick + D.play;
export const DECK_CHAIR_WIDE = 2 * OUTER + D.timber.thick;

export interface StandingFrames {
  readonly pivot: Flat2;
  readonly foot: Flat2;
  readonly head: Flat2;
  readonly hinge: Flat2;
  readonly heel: Flat2;
  readonly knees: Flat2;
  readonly notch: Flat2;
}

export function standsAt(notch: number): StandingFrames {
  const { long, short, prop, timber } = DECK_CHAIR;
  const opens = Math.acos((long.hinge ** 2 + notch ** 2 - prop ** 2) / (2 * long.hinge * notch));
  const rises = Math.atan2(short.foot * Math.sin(opens), long.foot + short.foot * Math.cos(opens));
  const falls = opens - rises;
  const pivot: Flat2 = [0.153, timber.deep / 2 + long.foot * Math.sin(rises)];
  const alongLong = (metres: number): Flat2 => [pivot[0] - metres * Math.cos(rises), pivot[1] + metres * Math.sin(rises)];
  const alongShort = (metres: number): Flat2 => [pivot[0] - metres * Math.cos(falls), pivot[1] - metres * Math.sin(falls)];
  return { pivot, foot: alongLong(-long.foot), head: alongLong(long.head), hinge: alongLong(long.hinge), heel: alongShort(short.foot), knees: alongShort(-short.knees), notch: alongShort(notch) };
}

const reaches = (from: Flat2, to: Flat2): number => Math.hypot(to[0] - from[0], to[1] - from[1]);
const beyond = (from: Flat2, to: Flat2, metres: number): Flat2 => {
  const share = 1 + metres / reaches(from, to);
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
};

function bar(from: Flat2, to: Flat2, z: number, { over = 0, deep = D.timber.deep as number, thick = D.timber.thick as number } = {}): Block {
  const leans = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const at: Flat2 = [(from[0] + to[0]) / 2 - over * Math.sin(leans), (from[1] + to[1]) / 2 + over * Math.cos(leans)];
  return { shape: 'block', at: [at[0], at[1], z], half: [reaches(from, to) / 2, deep / 2, thick / 2], leans, runs: 0, round: D.timber.round, finish: 'warmTimber' };
}

const across = ([x, y]: Flat2, half: number, thick: number, finish: FinishName): Rod => rod([[x, y, -half], [x, y, half]], thick, finish);

function teeth({ pivot, heel }: StandingFrames, z: number): readonly Block[] {
  const { short: { notches }, tooth, timber } = DECK_CHAIR;
  const edges = [notches[0] - tooth.past, ...notches.flatMap((at) => [at - tooth.slot / 2, at + tooth.slot / 2]), notches.at(-1)! + tooth.past];
  const spotAt = (metres: number): Flat2 => beyond(pivot, heel, metres - reaches(pivot, heel));
  return Array.from({ length: edges.length / 2 }, (_, nth) => bar(spotAt(edges[2 * nth + 1]!), spotAt(edges[2 * nth]!), z, { over: (timber.deep + tooth.tall) / 2, deep: tooth.tall }));
}

function frameOf(frames: StandingFrames): readonly Solid[] {
  const { pivot, foot, head, hinge, heel, knees, notch } = frames;
  const { timber, rail, propBar, bolt } = DECK_CHAIR;
  const rests = (timber.deep / 2 + propBar) / reaches(pivot, heel);
  const barAt: Flat2 = [notch[0] - (pivot[1] - heel[1]) * rests, notch[1] + (pivot[0] - heel[0]) * rests];
  return [
    ...[-1, 1].flatMap((side) => [
      bar(foot, beyond(foot, head, timber.deep / 2), side * INNER),
      bar(heel, beyond(heel, knees, timber.deep / 2), side * OUTER),
      bar(beyond(hinge, barAt, timber.deep * 0.3), beyond(barAt, hinge, timber.deep * 0.4), side * OUTER, { deep: timber.deep * 0.72 }),
      ...teeth(frames, side * OUTER),
      ...[pivot, hinge].map(([x, y]) => rod([[x, y, side * (INNER - timber.thick / 2 - bolt.past)], [x, y, side * (OUTER + timber.thick / 2 + bolt.past)]], bolt.thick, 'brass')),
    ]),
    across(head, INNER, rail, 'warmTimber'),
    across(knees, OUTER, rail, 'warmTimber'),
    across(barAt, OUTER, propBar, 'iron'),
    ...[[beyond(head, foot, -0.06), INNER], [beyond(knees, heel, -0.06), OUTER]].map(([at, half]) => across(at as Flat2, half as number, rail * 0.8, 'warmTimber')),
  ];
}

export const slingOf = ({ head, knees }: StandingFrames): readonly Flat2[] => {
  const over = D.rail + D.canvas.thick;
  return hungCloth({ from: [head[0] - over, head[1]], to: [knees[0] + over, knees[1]], long: D.canvas.long, bears: D.canvas.bears });
};

const wrapped = ([x, y]: Flat2, from: number, to: number, over = D.rail + D.canvas.thick): readonly Flat2[] => Array.from({ length: D.canvas.wraps + 1 }, (_, nth): Flat2 => {
  const turn = from + ((to - from) * nth) / D.canvas.wraps;
  return [x + over * Math.cos(turn), y + over * Math.sin(turn)];
});

const sheet = (path: readonly Flat2[], wide: number, z = 0, hollow = 0): Cloth => ({ shape: 'cloth', at: [0, 0, z], path, wide, finish: 'linen', folds: 0, deep: 0, hollow });

function canvasOf(frames: StandingFrames, sling: readonly Flat2[]): Cloth {
  return sheet([...wrapped(frames.head, -Math.PI / 2, Math.PI), ...sling.slice(1, -1), ...wrapped(frames.knees, 0, Math.PI * 1.5)], D.canvas.wide, 0, D.canvas.hollow);
}

function pillowOn({ head }: StandingFrames, sling: readonly Flat2[]): readonly Solid[] {
  const { pillow: { from, half, puffs, tapes }, rail } = DECK_CHAIR;
  const x = head[0] + from;
  const leans = Math.atan2(onHungCloth(sling, x + half[0]) - onHungCloth(sling, x - half[0]), 2 * half[0]);
  const over: Flat2 = [-Math.sin(leans), Math.cos(leans)];
  const lies = half[1] * (1 + puffs);
  const middle: Flat2 = [x + over[0] * lies, onHungCloth(sling, x) + over[1] * lies];
  const top: Flat2 = [middle[0] - half[0] * 0.92 * Math.cos(leans), middle[1] - half[0] * 0.92 * Math.sin(leans)];
  const outside = (rail + D.canvas.thick) * tapes.over;
  const tape = [top, ...wrapped(head, Math.PI / 2, Math.PI, outside), [head[0] - outside, head[1] - tapes.hangs] as const];
  return [cushion([...middle, 0], half, 'linen', { round: 0.026, puffs, leans }), ...[-tapes.aside, tapes.aside].map((z) => sheet(tape, tapes.wide, z))];
}

export function deckChair(notch: number = D.short.notches[D.stands]): PieceMade {
  const frames = standsAt(notch);
  const sling = slingOf(frames);
  const { head, knees, heel } = frames;
  const { at, sinks, fromFront, uprighter } = D.sits;
  const leans = (Math.atan2(frames.foot[0] - head[0], head[1] - frames.foot[1]) * 180) / Math.PI - uprighter;
  const half = DECK_CHAIR_WIDE / 2;
  return {
    name: 'deck chair',
    solids: [...frameOf(frames), canvasOf(frames, sling), ...pillowOn(frames, sling)],
    bodies: [boxOf([heel[0], knees[0]], [0, knees[1]], [-half, half]), boxOf([head[0], at - 0.25], [0, head[1]], [-half, half])],
    accepts: [takesSitter({ front: at + fromFront, back: head[0], tall: onHungCloth(sling, at) - sinks, half: D.canvas.wide / 2, reclined: { fromFront, leans } })],
  };
}
