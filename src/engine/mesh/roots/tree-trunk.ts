/** @central The foot and trunk of a jungle giant as one closed skin. Each buttress is a thin wall that sweeps out of the trunk, bends, and runs on into the ground as a root that rises and dives in the soil, forks, and ends under it. The trunk itself is anything but round: ribs wind up it as if several stems had grown together, burls swell out of it, and strangler roots come down its bark. No part of it is a pipe pushed into the lawn, and no end is ever open. */
import { add, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import { buttressAt, buttressTurnAt, FOOT_FLARES, type GroundUnder, LEVEL, type TreePlan } from '../../world/roots/jungle-trees.ts';
import { isFormed, pixelFrom, type SeenBetween, spacingFor, WOOD_FORMS, type WoodForm } from '../../mappings/geometry/index.ts';
import { roundedLine, roundedRing, softenedLine } from '../curve.ts';
import { between, type Body, type Paint, ROUND, roundAt } from './plant-body.ts';

export type TreeDetail = 'whole' | 'spare' | 'far' | 'distant' | 'speck';
export const isSeenClose = (detail: TreeDetail): boolean => detail === 'whole' || detail === 'spare';

export const GIANT_SEEN = { closest: 2.5, boughs: 9, whole: 25, spare: 80, far: 170, distant: 260 } as const;
const BEGINS: Readonly<Record<TreeDetail, number>> = { whole: GIANT_SEEN.closest, spare: GIANT_SEEN.whole, far: GIANT_SEEN.spare, distant: GIANT_SEEN.far, speck: GIANT_SEEN.distant };
const ENDS: Readonly<Record<TreeDetail, number>> = { whole: GIANT_SEEN.whole, spare: GIANT_SEEN.spare, far: GIANT_SEEN.far, distant: GIANT_SEEN.distant, speck: Infinity };
export const seenAs = (detail: TreeDetail): SeenBetween => ({ first: pixelFrom(BEGINS[detail]), last: pixelFrom(ENDS[detail]) });

const LAID = { sides: { whole: 9, spare: 8, far: 0, distant: 0, speck: 0 }, longest: 3, rounds: 2 } as const;

export function laidFor(form: WoodForm, girth: number, detail: TreeDetail, plainly: number, closest = 0): { readonly sides: number; readonly longest: number } {
  const first = Math.max(pixelFrom(closest), seenAs(detail).first);
  if (!isFormed(WOOD_FORMS[form], girth, first)) return { sides: plainly, longest: Infinity };
  const { around, along } = spacingFor(WOOD_FORMS[form], { along: 0, girth, stout: girth, own: 0 }, first);
  return { sides: Math.max(plainly, Math.min(LAID.sides[detail], Math.round((2 * Math.PI * girth) / around))), longest: Math.max(LAID.longest, along / girth) };
}

interface Column {
  readonly out: number;
  readonly aside: number;
  readonly even: number;
}

const VALLEY: Column = { out: 0, aside: 0, even: 0 };
const TRUNK_DETAIL: Readonly<Record<TreeDetail, { readonly columns: readonly Column[]; readonly heights: readonly number[]; readonly above: number }>> = {
  whole: {
    columns: [VALLEY, { out: 0.05, aside: -3.4, even: 0.125 }, { out: 0.34, aside: -1.7, even: 0.25 }, { out: 0.95, aside: -1, even: 0.375 }, { out: 1, aside: 0, even: 0.5 }, { out: 0.95, aside: 1, even: 0.625 }, { out: 0.34, aside: 1.7, even: 0.75 }, { out: 0.05, aside: 3.4, even: 0.875 }],
    heights: [-4, -1.6, -0.5, 0.1, 0.7, 1.4, 2.2, 3.1, 4.1, 5.2, 6.4, 7.7, 9.1, 10.6, 12.2, 14],
    above: 46,
  },
  spare: { columns: [VALLEY, { out: 0.34, aside: -1.7, even: 0.25 }, { out: 0.95, aside: -1, even: 0.4 }, { out: 0.95, aside: 1, even: 0.6 }, { out: 0.34, aside: 1.7, even: 0.75 }], heights: [-4, 0, 0.8, 1.8, 3, 4.4, 6, 7.8, 10, 12.5], above: 24 },
  far: { columns: [VALLEY, { out: 1, aside: 0, even: 0.5 }], heights: [-9, 0, 2, 4.5, 8], above: 10 },
  distant: { columns: [VALLEY, { out: 1, aside: 0, even: 0.5 }], heights: [-9, 0, 3, 8], above: 3 },
  speck: { columns: [{ out: 0.55, aside: 0, even: 0.5 }], heights: [-9, 0, 5], above: 2 },
};

export const TRUNK_LOOK = { thins: 0.4, flutes: 0.1, hollows: 0.1, lumps: [[2, 0.11, 0.13], [3, -0.17, 0.11], [5, 0.26, 0.07], [9, 0.12, 0.05]], roots: { long: [8, 16], girth: 0.42, dives: 0.5, heavy: 0.4, forks: 0.85, buds: 0.6 }, stranglers: { steps: 64, from: [0.35, 0.97], girth: [0.05, 0.15] } } as const;

export interface Trunk {
  readonly spineAt: (y: number) => Vec3;
  readonly girthAt: (y: number) => number;
  readonly columnAt: (buttress: number, column: Column, y: number) => Vec3;
  readonly skinAt: (turns: number, y: number) => { readonly at: Vec3; readonly out: Vec3 };
}

export function trunkOf({ recipe: { forks, girth, leans, wanders, chaos }, leanTurn, buttresses, phases, burls }: TreePlan): Trunk {
  const spineAt = (y: number): Vec3 => {
    const share = Math.max(0, y) / forks;
    const lean = leans * Math.sin(Math.min(share, 1.4) * Math.PI * 0.62) * Math.min(share, 1);
    const comes = wanders * smoothstep(0.08, 0.5, share);
    const kinks = [[4.6, 1], [8.7, 0.3], [15, 0.05]] as const;
    const wanderAt = (first: number): number => comes * kinks.reduce((sum, [bends, far], index) => sum + far * Math.sin(share * bends + phases[first + index]!), 0);
    return add(roundAt(leanTurn, lean, y), [wanderAt(0), 0, wanderAt(3)]);
  };
  const girthAt = (y: number): number => girth * (1 - TRUNK_LOOK.thins * Math.min(1.2, Math.max(0, y / forks)) + FOOT_FLARES * Math.exp(-Math.max(0, y) / 4));
  const lumpAt = (turn: number, y: number): number => {
    const ribs = TRUNK_LOOK.lumps.reduce((sum, [sides, winds, far], index) => sum + far * Math.sin(sides * turn + winds * y + phases[index + 5]!), 0);
    const swellings = burls.reduce((sum, burl) => {
      const apart = Math.atan2(Math.sin(turn - burl.turn), Math.cos(turn - burl.turn)) * girth;
      return sum + burl.swells * Math.exp(-(apart * apart + (y - burl.y) ** 2) / (burl.wide * burl.wide));
    }, 0);
    return 1 + chaos * ribs + swellings;
  };
  const columnAt = (index: number, { out, aside, even }: Column, y: number): Vec3 => {
    const own = buttresses[index]!;
    const before = buttresses[(index + buttresses.length - 1) % buttresses.length]!;
    const every = (2 * Math.PI) / buttresses.length;
    const spaced = own.turn + (even - 0.5) * every;
    const radius = girthAt(y) * lumpAt(spaced, y);
    const flute = radius * TRUNK_LOOK.flutes * (1 - 0.6 * Math.min(1, Math.max(0, y / forks)));
    const extent = buttressAt(own, y);
    const spread = smoothstep(0, 2, extent);
    if (out === 0) {
      const turnBefore = before.turn > own.turn ? before.turn - 2 * Math.PI : before.turn;
      return add(spineAt(y), roundAt((own.turn + turnBefore) / 2, radius * (1 - TRUNK_LOOK.hollows), 0));
    }
    const metresOut = (extent + flute) * out;
    const reach = radius + metresOut;
    const offset = Math.max(-0.4 * every, Math.min(0.4 * every, (aside * own.thick * (1 + 0.5 * smoothstep(3, 0, y))) / reach));
    const wall = buttressTurnAt(own, metresOut) + offset;
    return add(spineAt(y), roundAt(spaced + (wall - spaced) * spread, reach, 0));
  };
  const skinAt = (turns: number, y: number): { at: Vec3; out: Vec3 } => {
    const { columns } = TRUNK_DETAIL.whole;
    const place = (turns - Math.floor(turns)) * buttresses.length * columns.length;
    const pointAt = (column: number): Vec3 => {
      const whole = Math.floor(column) % (buttresses.length * columns.length);
      return columnAt(Math.floor(whole / columns.length), columns[whole % columns.length]!, y);
    };
    const part = place - Math.floor(place);
    const at = add(scale(pointAt(place), 1 - part), scale(pointAt(place + 1), part));
    const [x, , z] = sub(pointAt(place + 1), pointAt(place));
    const flat = normalize([z, 0, -x]);
    const [spineX, , spineZ] = spineAt(y);
    const isOutward = flat[0] * (at[0] - spineX) + flat[2] * (at[2] - spineZ) > 0;
    return { at, out: isOutward ? flat : scale(flat, -1) };
  };
  return { spineAt, girthAt, columnAt, skinAt };
}

function growTrunk(body: Body, plan: TreePlan, detail: TreeDetail): void {
  const { heights, above, columns } = TRUNK_DETAIL[detail];
  const { forks } = plan.recipe;
  const { spineAt, columnAt } = trunkOf(plan);
  const feet = heights.filter((y) => y < forks * 0.75);
  const last = feet.at(-1)!;
  const rounds = detail === 'whole' ? LAID.rounds : 1;
  const known = [...feet, ...Array.from({ length: above }, (_, step) => last + ((forks - last) * (step + 1)) / above)];
  const levels = known.flatMap((y, ring) => (ring === known.length - 1 ? [y] : Array.from({ length: rounds }, (_, part) => y + ((known[ring + 1]! - y) * part) / rounds)));
  const shadeAt = (ring: number, column: number): Paint => {
    const crevice = 1 - smoothstep(1.5, 15, levels[ring]!);
    return { matter: 'bark', shade: 1 - crevice * 0.62 * (1 - columns[Math.floor(column / rounds) % columns.length]!.out) - 0.16 * smoothstep(2, 0, levels[ring]!) };
  };
  const ringAt = (y: number): readonly Vec3[] => plan.buttresses.flatMap((_, index) => columns.map((column) => columnAt(index, column, y)));
  body.skin(levels.map((y) => (rounds === 1 ? ringAt(y) : roundedRing(ringAt(y), rounds))), spineAt(forks + 1.4), shadeAt, plan.recipe.girth);
}

const ROUGHER: Readonly<Record<TreeDetail, number>> = { whole: ROUND, spare: ROUND * 1.8, far: ROUND * 3, distant: ROUND * 3, speck: ROUND * 3 };

export interface SurfaceRoot {
  readonly points: readonly Vec3[];
  readonly girths: readonly number[];
}

export function surfaceRootsOf(plan: TreePlan, forksMost: number, groundAt: GroundUnder = LEVEL): readonly SurfaceRoot[] {
  const grown: SurfaceRoot[] = [];
  const { long, girth: thick, dives, forks } = TRUNK_LOOK.roots;
  const { girthAt } = trunkOf(plan);
  const dice = diceOf(plan.seed, 5);
  const steps = 22;
  const root = (from: Vec3, turn: number, metres: number, girth: number, forksLeft: number, collar: number): void => {
    let [at, way] = [from, turn];
    const [bends, phase] = [(dice() - 0.5) * 1.1, dice() * 6];
    const points: Vec3[] = [];
    for (let step = 0; step <= steps; step++) {
      const share = step / steps;
      const rises = girth * 0.25 * (1 - share) + dives * Math.min(1, girth / TRUNK_LOOK.roots.heavy) * Math.sin(share * 9 + phase) * share * (1 - share) * 2 - (girth + 0.7) * share ** 3;
      points.push([at[0], (from[1] - groundAt(from[0], from[2])) * (1 - Math.min(1, share * 4)) + rises + groundAt(at[0], at[2]), at[2]]);
      way += (bends / steps) * 1.6 + (0.5 * Math.sin(share * 11 + phase * 2)) / steps * 3;
      at = add(at, roundAt(way, metres / steps, 0));
    }
    grown.push(roundedLine({ points, girths: points.map((_, step) => girth * (1 - 0.86 * (step / steps) ** 0.8) * (step === 0 ? collar : 1)) }, 3));
    const parting = Math.round(steps * 0.4);
    for (let fork = 0; fork < forksLeft; fork++) if (dice() < forks) root(points[parting + fork * 2]!, turn + (fork % 2 ? -1 : 1) * (0.4 + 0.6 * dice()), metres * 0.55, girth * 0.5, forksLeft - 1, TRUNK_LOOK.roots.buds);
  };
  for (const buttress of plan.buttresses) {
    const out = buttress.reach * 0.72;
    const turn = buttressTurnAt(buttress, out);
    const outer = buttressTurnAt(buttress, buttress.reach);
    const [x, , z] = roundAt(turn, girthAt(0) + out, 0);
    root([x, groundAt(x, z) + 0.02, z], outer + (outer - turn) * 2, between(long, dice()), thick * (0.75 + 0.5 * dice()) + buttress.thick * 0.35, forksMost, 1);
  }
  return grown;
}

function growSurfaceRoots(body: Body, plan: TreePlan, detail: TreeDetail, groundAt: GroundUnder): void {
  if (detail === 'distant' || detail === 'speck') return;
  const plainly = detail === 'whole' ? 8 : isSeenClose(detail) ? 4 : 3;
  for (const { points, girths } of surfaceRootsOf(plan, isSeenClose(detail) ? 2 : 0, groundAt)) {
    const { sides, longest } = laidFor('arm', girths[0]!, detail, plainly);
    body.tube(points, girths, sides, (share) => ({ matter: 'bark', shade: 0.72 + 0.2 * share }), ROUGHER[detail], longest);
  }
}

function growStranglers(body: Body, plan: TreePlan, detail: TreeDetail): void {
  if (!isSeenClose(detail)) return;
  const { steps, from, girth: thick } = TRUNK_LOOK.stranglers;
  const { recipe: { forks, girth, chaos, dwellers }, seed } = plan;
  const isWhole = detail === 'whole';
  const { skinAt } = trunkOf(plan);
  const dice = diceOf(seed, 6);
  for (let index = 0; index < Math.round(dwellers.stranglers[isWhole ? 0 : 1] * chaos); index++) {
    const [first, high, phase, own] = [dice(), forks * between(from, dice()), dice() * 6, girth * between(thick, dice() ** 1.6)];
    const points = softenedLine(Array.from({ length: steps + 1 }, (_, step): Vec3 => {
      const y = high + (-1.5 - high) * (step / steps);
      const loose = smoothstep(0, 12, y);
      const { at, out } = skinAt(first + loose * (0.13 * Math.sin(y * 0.16 + phase) + 0.045 * Math.sin(y * 0.47 + phase * 3)), y);
      return add(at, scale(out, own * 0.35));
    }), 5);
    const { sides, longest } = laidFor('arm', own, detail, isWhole ? 7 : 4);
    body.tube(points, points.map((_, step) => own * (0.3 + 0.7 * Math.min(1, (step / steps) * 1.8))), sides, () => ({ matter: 'bark', shade: 0.86 }), ROUGHER[detail], longest);
  }
}

export function growFoot(body: Body, plan: TreePlan, detail: TreeDetail, groundAt: GroundUnder = LEVEL): void {
  growTrunk(body, plan, detail);
  growSurfaceRoots(body, plan, detail, groundAt);
  growStranglers(body, plan, detail);
}
