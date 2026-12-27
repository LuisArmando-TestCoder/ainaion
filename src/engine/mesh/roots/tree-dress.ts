/** @central Everything that lives on a jungle giant. Its own leaves stand in whorls round the twigs, darker the deeper they sit in the crown. On its limbs grow bromeliads, bird's nest ferns, drooping ferns and orchids, moss hangs from them in a fringe, and climbers wind up the trunk. */
import { add, anyPerpendicular, cross, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import type { TreePlan } from '../../world/roots/jungle-trees.ts';
import { softenedLine } from '../curve.ts';
import { between, type Body, type Dice, type Paint, ROUND, roundAt } from './plant-body.ts';
import { isTwig, type Limb } from './tree-limbs.ts';
import { isSeenClose, type TreeDetail, type Trunk } from './tree-trunk.ts';

interface Dress {
  readonly whorls: number;
  readonly leaflets: number;
  readonly larger: number;
  readonly isPointed: boolean;
}

export const CROWN_LEAVES: Readonly<Record<TreeDetail, Dress>> = {
  whole: { whorls: 3300, leaflets: 3, larger: 1.3, isPointed: true },
  spare: { whorls: 1700, leaflets: 3, larger: 2.05, isPointed: false },
  far: { whorls: 1300, leaflets: 1, larger: 3.2, isPointed: false },
  distant: { whorls: 250, leaflets: 1, larger: 6.9, isPointed: false },
  speck: { whorls: 110, leaflets: 1, larger: 10.5, isPointed: false },
};
export const EPIPHYTES = { bromeliads: [46, 22], nests: [18, 10], ferns: [34, 6], orchids: [16, 0], climbers: [6, 5], fringe: [1200, 260], tufts: [11000, 0] } as const;

const MOSS_PIECES = 3;
const MOSSY = { upTo: 11, long: [0.08, 0.24] } as const;
const UP: Vec3 = [0, 1, 0];
const twigsOf = (limbs: readonly Limb[]): readonly Limb[] => limbs.filter(isTwig);

function along({ points }: Limb, share: number): { readonly at: Vec3; readonly way: Vec3; readonly piece: number } {
  const place = Math.min(points.length - 1.001, Math.max(0, share) * (points.length - 1));
  const piece = Math.floor(place);
  const [from, to] = [points[piece]!, points[piece + 1]!];
  return { at: add(from, scale(sub(to, from), place - piece)), way: normalize(sub(to, from)), piece };
}

export function growCrown(body: Body, plan: TreePlan, limbs: readonly Limb[], detail: TreeDetail): void {
  const { whorls, leaflets, larger, isPointed } = CROWN_LEAVES[detail];
  const dice = diceOf(plan.seed, 3);
  const twigs = twigsOf(limbs);
  const grown = twigs.reduce<number[]>((sums, { points }) => [...sums, (sums.at(-1) ?? 0) + length(sub(points.at(-1)!, points[0]!))], []);
  const twigAt = (metres: number): number => Math.max(0, grown.findIndex((sum) => sum >= metres));
  const tips = twigs.map(({ points }) => points.at(-1)!);
  const middle = scale(tips.reduce<Vec3>((sum, tip) => add(sum, tip), [0, 0, 0]), 1 / tips.length);
  const reach = Math.max(...tips.map((tip) => Math.hypot(tip[0] - middle[0], tip[2] - middle[2])));
  const [low, high] = [Math.min(...tips.map(([, y]) => y)), Math.max(...tips.map(([, y]) => y))];
  const { long, per } = plan.recipe.leaves;
  const wanted = Math.round(whorls * per);
  for (let index = 0; index < wanted; index++) {
    const twig = twigs[twigAt(((index * 0.6180339887) % 1) * grown.at(-1)!)]!;
    const { at, way } = along(twig, index % 3 === 0 ? 1 : 0.15 + 0.85 * dice() ** 0.7);
    const out: Vec3 = [(at[0] - middle[0]) / reach, (at[1] - low) / Math.max(1, high - low), (at[2] - middle[2]) / reach];
    const deep = Math.min(1, Math.hypot(out[0], out[2]) * 0.45 + out[1] * 0.75);
    const crown = normalize([out[0] * 0.7, 0.5 + 0.6 * out[1], out[2] * 0.7]);
    const right = anyPerpendicular(way);
    const over = cross(way, right);
    const stalk = 0.2 + 1.3 * dice();
    const heart = add(at, scale(normalize(add(add(scale(right, dice() - 0.5), scale(over, dice() - 0.5)), scale(UP, 0.7))), stalk * larger ** 0.5));
    const first = dice() * 2 * Math.PI;
    const size = long * larger * (0.75 + 0.5 * dice());
    const sways = 0.12 + 0.16 * dice();
    const paint: Paint = { matter: 'leaf', shade: (0.3 + 0.7 * deep) * (0.86 + 0.14 * dice()), sways, glow: 0.02 };
    for (let leaflet = 0; leaflet < leaflets; leaflet++) {
      const turn = first + (leaflet / leaflets) * 2 * Math.PI;
      const flat = leaflets === 1 ? 0.25 * (dice() - 0.5) : 0.05 - 0.5 * dice();
      const toward = normalize(add(roundAt(turn, 1, flat), scale(way, 0.35)));
      const side = normalize(cross(toward, UP));
      const face = normalize(add(cross(side, toward), scale(crown, 0.7)));
      body.leaf({ at: add(heart, scale(toward, leaflets === 1 ? 0 : size * 0.52)), along: toward, normal: face, long: size, wide: size * (leaflets === 1 ? 0.78 : leaflets === 3 ? 0.52 : 0.36), paint, isPointed });
    }
  }
}

interface Perch {
  readonly at: Vec3;
  readonly out: Vec3;
}

const strap = (body: Body, { at, out }: Perch, turn: number, { long, wide, lifts, droops, pieces }: { readonly long: number; readonly wide: number; readonly lifts: number; readonly droops: number; readonly pieces: number }, paintAt: (share: number) => Paint): void => {
  const right = anyPerpendicular(out);
  const over = cross(out, right);
  const flat = normalize(add(scale(right, Math.cos(turn)), scale(over, Math.sin(turn))));
  const side = normalize(cross(out, flat));
  const points = Array.from({ length: pieces + 1 }, (_, piece): Vec3 => {
    const share = piece / pieces;
    return add(at, add(add(scale(flat, long * share * (0.55 + 0.35 * share)), scale(out, long * lifts * Math.sin(share * 1.9))), [0, -long * droops * share * share, 0]));
  });
  body.ribbon(points, () => side, (share) => wide * Math.max(0.04, Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * share)) ** 0.7 * (1 - 0.25 * share)), paintAt, 0.4);
};

function bromeliad(body: Body, dice: Dice, perch: Perch, size: number, isWhole: boolean): void {
  const count = isWhole ? 13 : 7;
  const pieces = isWhole ? 4 : 2;
  for (let index = 0; index < count; index++) {
    const inner = index / count;
    const isHeart = inner > 0.7;
    strap(body, perch, index * 2.39996, { long: size * (isHeart ? 0.55 : 1.05 - 0.3 * inner), wide: size * (isHeart ? 0.12 : 0.15), lifts: 0.5 + 0.75 * inner, droops: 0.5 * (1 - inner) + 0.1 * dice(), pieces }, (share) => (isHeart ? { matter: 'petal', shade: 0.7 + 0.3 * share, glow: 0.12 + 0.2 * share } : { matter: 'fern', shade: 0.4 + 0.6 * share, sways: 0.12 * share }));
  }
}

function birdNest(body: Body, dice: Dice, perch: Perch, size: number, isWhole: boolean): void {
  const count = isWhole ? 15 : 8;
  for (let index = 0; index < count; index++) strap(body, perch, index * 2.39996, { long: size * (0.8 + 0.4 * dice()), wide: size * 0.21, lifts: 0.62 + 0.3 * dice(), droops: 0.35 + 0.4 * dice(), pieces: isWhole ? 5 : 3 }, (share) => ({ matter: 'fern', shade: 0.35 + 0.65 * share, sways: 0.2 * share, glow: 0.04 }));
}

function droopingFern(body: Body, dice: Dice, { at, out }: Perch, size: number): void {
  for (let frond = 0; frond < 5; frond++) {
    const turn = frond * 1.257 + dice();
    const way = normalize(add(roundAt(turn, 1, 0), scale(out, 0.4)));
    const side = normalize(cross(way, UP));
    const place = (share: number): Vec3 => add(at, add(scale(way, size * 0.75 * Math.sin(share * 1.4)), [0, size * (0.25 * share - 1.15 * share * share), 0]));
    body.ribbon([0, 0.35, 0.7, 1].map(place), () => side, () => 0.018, () => ({ matter: 'fern', shade: 0.5, sways: 0.25 }));
    for (let pair = 1; pair < 9; pair++) {
      const share = pair / 9;
      const pinna = size * 0.3 * Math.sin(Math.PI * (0.15 + 0.8 * share));
      for (const hand of [-1, 1]) {
        const toward = normalize(add(scale(side, hand), [0, -0.35, 0]));
        body.leaf({ at: add(place(share), scale(toward, pinna / 2)), along: toward, normal: normalize(add(way, [0, 0.7, 0])), long: pinna, wide: size * 0.1, paint: { matter: 'fern', shade: 0.55 + 0.4 * share, sways: 0.2 + 0.4 * share } });
      }
    }
  }
}

function orchid(body: Body, dice: Dice, perch: Perch, size: number): void {
  for (let leaf = 0; leaf < 4; leaf++) strap(body, perch, leaf * 1.57 + dice(), { long: size * 0.5, wide: size * 0.13, lifts: 0.5, droops: 0.3, pieces: 2 }, (share) => ({ matter: 'fern', shade: 0.5 + 0.4 * share }));
  const way = normalize(add(roundAt(dice() * 2 * Math.PI, 1, 0.2), perch.out));
  const place = (share: number): Vec3 => add(perch.at, add(scale(way, size * 1.1 * share), [0, size * (0.75 * share - 1.25 * share * share), 0]));
  body.tube(Array.from({ length: 41 }, (_, piece) => place(piece / 40)), Array.from({ length: 41 }, (_, piece) => 0.011 - 0.00018 * piece), 3, () => ({ matter: 'fern', shade: 0.7, sways: 0.15 }));
  for (let flower = 0; flower < 8; flower++) {
    const at = place(0.36 + (0.64 * flower) / 7);
    const face = normalize(add(roundAt(dice() * 6.3, 0.7, 0.1), way));
    const right = anyPerpendicular(face);
    const over = cross(face, right);
    for (let petal = 0; petal < 5; petal++) {
      const turn = (petal / 5) * 2 * Math.PI + 0.3;
      const toward = normalize(add(add(scale(right, Math.cos(turn)), scale(over, Math.sin(turn))), scale(face, 0.25)));
      body.leaf({ at: add(at, scale(toward, 0.045)), along: toward, normal: face, long: 0.1, wide: 0.068, paint: { matter: 'petal', glow: 0.25, sways: 0.18 }, tipGlow: 0.5 });
    }
  }
}

function climber(body: Body, dice: Dice, { skinAt }: Trunk, { recipe: { forks }, buttresses: { length: valleys } }: TreePlan, isWhole: boolean): void {
  const [first, winds, tall] = [Math.floor(dice() * valleys) / valleys, (dice() - 0.5) * 0.7, Math.min(forks * 0.8, 14 + 16 * dice())];
  const steps = Math.round(tall * (isWhole ? 6 : 1.8));
  const perch = (share: number): Perch => {
    const { at, out } = skinAt(first + winds * share ** 1.6 + 0.02 * Math.sin(share * 23), 0.05 + tall * share);
    return { at: add(at, scale(out, 0.05)), out };
  };
  const stem = softenedLine(Array.from({ length: 81 }, (_, piece) => perch(piece / 80).at), 24);
  body.tube(stem, stem.map((_, piece) => 0.07 * (1 - 0.7 * (piece / stem.length))), 4, () => ({ matter: 'bark', shade: 0.75 }), isWhole ? ROUND : ROUND * 1.5);
  for (let step = 0; step < steps; step++) {
    const share = (step + dice() * 0.6) / steps;
    const { at, out } = perch(share);
    const side = normalize(cross(out, UP));
    const hand = (step % 2 ? 1 : -1) * (0.4 + 0.5 * dice());
    const long = (0.3 + 0.34 * dice()) * (1.1 - 0.4 * share) * (isWhole ? 1 : 1.7);
    const toward = normalize(add(add(scale(side, hand), [0, -0.65 - 0.4 * dice(), 0]), scale(out, 0.55)));
    body.leaf({ at: add(at, scale(toward, long * 0.5)), along: toward, normal: normalize(add(out, [0, 0.8, 0])), long, wide: long * 0.74, paint: { matter: 'fern', shade: 0.62 + 0.38 * dice(), sways: 0.07, glow: 0.03 }, isPointed: isWhole });
  }
}

function mossTuft(body: Body, dice: Dice, { skinAt }: Trunk): void {
  const { at, out } = skinAt(dice(), 0.05 + MOSSY.upTo * dice() ** 1.7);
  const long = between(MOSSY.long, dice() ** 1.5);
  const toward = normalize(add(add(out, scale(UP, 0.25)), [0.8 * (dice() - 0.5), 0.8 * (dice() - 0.5), 0.8 * (dice() - 0.5)]));
  body.leaf({ at: add(at, scale(toward, long * 0.4)), along: toward, normal: normalize(add(out, anyPerpendicular(toward))), long, wide: long * 0.2, paint: { matter: 'moss', shade: 0.7 + 0.3 * dice() } });
}

function hangingMoss(body: Body, dice: Dice, limbs: readonly Limb[], count: number, isWhole: boolean): void {
  const bearing = limbs.filter(({ order }) => order < 2);
  for (let index = 0; index < count; index++) {
    const limb = bearing[Math.floor(dice() * bearing.length)]!;
    const { at, way, piece } = along(limb, 0.06 + 0.9 * dice());
    const girth = limb.girths[piece]!;
    const long = 0.3 + 1.3 * dice() ** 1.5;
    const side = normalize([way[0] + 0.5 * (dice() - 0.5), 0, way[2] + 0.5 * (dice() - 0.5)]);
    const from = add(at, add(scale(normalize(cross(way, UP)), (dice() - 0.5) * girth * 1.5), [0, -girth * 0.72, 0]));
    const bow = 0.06 * long;
    body.ribbon(Array.from({ length: MOSS_PIECES + 1 }, (_, step): Vec3 => add(from, [bow * Math.sin(step * 1.7 + index), (-long * step) / MOSS_PIECES, bow * Math.cos(step * 1.3 + index)])), () => side, (share) => (isWhole ? 0.13 : 0.24) * (1 - 0.9 * share), (share) => ({ matter: 'beard', shade: 0.55 + 0.45 * share, sways: share * 0.48 }));
  }
}

export function dressTree(body: Body, plan: TreePlan, trunk: Trunk, limbs: readonly Limb[], detail: TreeDetail): void {
  if (!isSeenClose(detail)) return;
  const dice = diceOf(plan.seed, 4);
  const isWhole = detail === 'whole';
  const { forks } = plan.recipe;
  const low = 4 / forks;
  const many = (kind: keyof typeof EPIPHYTES): readonly number[] => Array.from({ length: EPIPHYTES[kind][isWhole ? 0 : 1] }, (_, index) => index);
  const stout = limbs.filter(({ order }) => order === 0);
  const onLimb = (): Perch => {
    const limb = stout[Math.floor(dice() * stout.length)]!;
    const { at, way, piece } = along(limb, 0.1 + 0.6 * dice() ** 1.3);
    const lifted = sub(UP, scale(way, way[1]));
    const out = normalize(add(length(lifted) > 0.2 ? lifted : anyPerpendicular(way), scale(normalize(cross(way, UP)), dice() - 0.5)));
    return { at: add(at, scale(out, limb.girths[piece]! * 0.82)), out };
  };
  const onTrunk = (from: number, to: number): Perch => {
    const { at, out } = trunk.skinAt(dice(), forks * between([from, to], dice() ** 1.8));
    return { at, out: normalize(add(out, [0, 0.55, 0])) };
  };
  for (const index of many('bromeliads')) bromeliad(body, dice, index % 2 === 0 ? onTrunk(low, 0.9) : onLimb(), 0.8 + 0.9 * dice(), isWhole);
  for (const index of many('nests')) birdNest(body, dice, index % 2 === 0 ? onTrunk(low * 1.4, 0.9) : onLimb(), 1.4 + 1.1 * dice(), isWhole);
  many('ferns').forEach((index) => droopingFern(body, dice, index % 2 === 0 ? onTrunk(low * 0.7, 0.5) : onLimb(), 0.9 + 0.8 * dice()));
  for (const index of many('orchids')) orchid(body, dice, index % 2 === 0 ? onTrunk(low * 0.5, 0.25) : onLimb(), 0.7 + 0.5 * dice());
  many('tufts').forEach(() => mossTuft(body, dice, trunk));
  many('climbers').forEach(() => climber(body, dice, trunk, plan, isWhole));
  hangingMoss(body, dice, limbs, many('fringe').length, isWhole);
}
