/** @central How the limbs of one plant grow out of each other. They are a family: whatever is added to it wears one skin with all the others, the smooth union of them, relief and all, that swells the corner between two limbs and runs on into each. Every limb is laid as if it stood alone, and over the places where limbs meet `joints` lays closed pieces of the shared skin, nets whose meshes are as wide as the thinner limb asks and which are cut from one grid, so two roots side by side share their knots. Where nets of two widths meet, the finer runs on for as long as a mesh of the widest, so no hole is left between them. The rim of a net lies in the plain bark, with the same light and the same grain, and slips under it, while the rest stands a little over the bark it covers, so that no flat mesh lets a limb show through: no gap, no step and no hard edge is left, and a limb can be added or left out without a word to the others. Every corner belongs to the limb it is nearest to and says where on that limb it is, so bark, wind and light go on as they would without a net. Nobody says who grows from whom: limbs that come near each other are found block by block. `outAt` is the same skin for whatever sits on it, and `outside` for whoever touches it: how far a place is from the joints, and where there is none, from just under the bark. With `elders` only the first so many limbs count, and the joints that have one of them in it. */
import { add, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { Patient } from '../../math/patience.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { type LayeredForm, mostRelief, type SeenBetween } from './form-grammar.ts';
import { type Beside, besideLimb, nearestOn } from './limb-nearness.ts';
import { type RingedLine, turnToward } from './limb-line.ts';
import { drawnForm, type LimbRing } from './limb-skin.ts';
import { stillStands } from './stands-out.ts';

export const LIMB_JOINS = { reach: 1.5, farthest: 1.25, slipsUnder: 0.05, rises: 1, parallel: 0.25, steps: 7, near: 0.02, meshes: [0.42, 0.9], pixels: 18, minds: 2.05, looks: 8, sharesMeshes: 0.3, block: 6, most: 12000, atATime: 150 } as const;

export interface LaidMost {
  readonly around: number;
  readonly along: number;
}

export interface FamilyLimb {
  readonly line: RingedLine;
  readonly form: LayeredForm;
  readonly most?: LaidMost;
  readonly seen?: SeenBetween | SeenAt;
}

export interface JointCorner {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly sinks: number;
  readonly heart: Vec3;
  readonly angle: number;
  readonly girth: number;
  readonly along: number;
}

export interface JointPatch {
  readonly line: RingedLine;
  readonly corners: readonly JointCorner[];
  readonly triangles: readonly number[];
}

export type SeenAt = (at: Vec3) => SeenBetween;

export interface LimbFamily {
  readonly add: (limb: FamilyLimb) => void;
  readonly joints: (seenAt: SeenAt, most: LaidMost) => Patient<readonly JointPatch[]>;
  readonly outside: (seenAt: SeenAt, most: LaidMost, elders?: number) => (at: Vec3, enough?: number) => number;
  readonly outAt: (ring: LimbRing, plain: Vec3, out: Vec3) => number;
}

interface Shared {
  readonly outside: number;
  readonly sinks: number;
  readonly slips: number;
  readonly joined: number;
  readonly limb: number;
  readonly younger: number;
  readonly elder: number;
}

interface Near {
  readonly limb: number;
  readonly from: number;
  readonly to: number;
}

interface Found extends Beside {
  readonly limb: number;
}

type SkinAt = (at: Vec3, enough?: number) => Shared;

const CLOSEST: SeenBetween = { first: 1e-4, last: 1e-4 };
const ALONE: Shared = { outside: Infinity, sinks: 0, slips: 0, joined: 0, limb: 0, younger: 0, elder: 0 };
const SPAN = 4096;

const heightOf = ({ outside, slips }: Shared): number => outside + slips;
const nameOf = ([x, y, z]: Vec3): number => ((x + SPAN / 2) * SPAN + y + SPAN / 2) * SPAN + z + SPAN / 2;
const cellAt = (at: Vec3, wide: number): Vec3 => [Math.floor(at[0] / wide), Math.floor(at[1] / wide), Math.floor(at[2] / wide)];
const mostSpread = (girth: number): number => LIMB_JOINS.reach * LIMB_JOINS.farthest * girth;
const wideBetween = (one: number, other: number): number => LIMB_JOINS.reach * Math.min(one, other);
const stillJoins = (one: number, other: number, metresPerPixel: number): number => stillStands(wideBetween(one, other) / 4, metresPerPixel * LIMB_JOINS.minds);

function swelling(one: Beside, other: Beside): number {
  const wide = wideBetween(one.girth, other.girth);
  const apart = Math.abs(one.outside - other.outside);
  if (apart >= wide) return 0;
  const parts = Math.min(1, LIMB_JOINS.parallel + 1 - dot(one.toward, other.toward));
  return (wide / 4) * parts * (1 - apart / wide) ** 2;
}

const mostJoined = (stoutest: number, next: number): number => (wideBetween(stoutest, next) / 4) * (1 + LIMB_JOINS.parallel) + LIMB_JOINS.slipsUnder * stoutest;

type NearAt = (at: Vec3) => readonly Near[];

function nearBy(limbs: readonly FamilyLimb[], block: number): NearAt {
  const reaches = limbs.map(({ line, form }) => line.rings.map((ring) => ring.girth + mostRelief(form, { ...ring, stout: line.stout }) + mostSpread(ring.girth)));
  const blocks = new Map<number, Near[]>();
  limbs.forEach(({ line: { rings } }, limb) => rings.slice(1).forEach(({ at: to }, piece) => {
    const from = rings[piece]!.at;
    const reach = Math.max(reaches[limb]![piece]!, reaches[limb]![piece + 1]!);
    const low = cellAt([Math.min(from[0], to[0]) - reach, Math.min(from[1], to[1]) - reach, Math.min(from[2], to[2]) - reach], block);
    const high = cellAt([Math.max(from[0], to[0]) + reach, Math.max(from[1], to[1]) + reach, Math.max(from[2], to[2]) + reach], block);
    for (let x = low[0]; x <= high[0]; x++) for (let y = low[1]; y <= high[1]; y++) for (let z = low[2]; z <= high[2]; z++) {
      const name = nameOf([x, y, z]);
      const found = blocks.get(name) ?? [];
      blocks.set(name, found);
      const last = found.at(-1);
      if (last?.limb === limb) found[found.length - 1] = { limb, from: last.from, to: piece + 1 };
      else found.push({ limb, from: piece, to: piece + 1 });
    }
  }));
  return (at) => blocks.get(nameOf(cellAt(at, block))) ?? [];
}

const seenOf = ({ seen }: FamilyLimb, seenAt: SeenAt): SeenAt => (typeof seen === 'function' ? seen : seen ? () => seen : seenAt);

function sharedSkin(limbs: readonly FamilyLimb[], nearAt: NearAt, seenAt: SeenAt): SkinAt {
  const skins = limbs.map((limb) => besideLimb(limb.line, limb.form, seenOf(limb, seenAt)));
  const stoutAt = (limb: number, piece: number): number => Math.max(limbs[limb]!.line.rings[piece]!.girth, limbs[limb]!.line.rings[piece + 1]!.girth);
  return (at, enough = Infinity) => {
    const near = nearAt(at);
    if (near.length === 0) return ALONE;
    const places = near.map(({ limb, from, to }) => skins[limb]!.nearest(at, from, to));
    const least = near.map(({ limb }, index) => skins[limb]!.roughly(places[index]!));
    const closest = Math.min(...least);
    if (closest > enough) {
      const [stoutest = 0, next = 0] = near.map(({ limb }, index) => stoutAt(limb, places[index]!.piece)).sort((one, other) => other - one);
      const neverNearer = closest - mostJoined(stoutest, next);
      if (neverNearer > enough) return { ...ALONE, outside: neverNearer };
    }
    const likely = least.indexOf(closest);
    const first = { ...skins[near[likely]!.limb]!.exactly(at, places[likely]!), limb: near[likely]!.limb };
    let nearest: Found = first;
    const found: Found[] = [];
    for (let index = 0; index < near.length; index++) {
      const { limb } = near[index]!;
      if (least[index]! > nearest.outside + wideBetween(limbs[limb]!.line.rings[places[index]!.piece]!.girth, nearest.girth)) continue;
      const beside = index === likely ? first : { ...skins[limb]!.exactly(at, places[index]!), limb };
      found.push(beside);
      if (beside.outside < nearest.outside) nearest = beside;
    }
    let [joined, sunk, younger, elder, slips] = [0, 0, 0, 0, LIMB_JOINS.slipsUnder * nearest.girth];
    for (let index = 1; index < found.length; index++) for (let before = 0; before < index; before++) {
      const [one, other] = [found[before]!, found[index]!];
      const stands = swelling(one, other);
      if (stands === 0) continue;
      const seen = seenOf(limbs[other.limb]!, seenAt)(at);
      const stays = stillJoins(one.girth, other.girth, seen.first);
      const height = stands * stays - (Math.min(one.outside, other.outside) - nearest.outside);
      if (height <= joined) continue;
      [joined, sunk, younger, elder, slips] = [height, height * (1 - Math.min(1, stillJoins(one.girth, other.girth, seen.last) / stays)), Math.max(one.limb, other.limb), Math.min(one.limb, other.limb), LIMB_JOINS.slipsUnder * Math.min(one.girth, other.girth)];
    }
    return { outside: nearest.outside - joined, sinks: nearest.sinks + sunk, slips: slips * (1 - (1 + LIMB_JOINS.rises) * smoothstep(0, slips, joined)), joined, limb: nearest.limb, younger, elder };
  };
}

const CORNERS: readonly Vec3[] = Array.from({ length: 8 }, (_, corner): Vec3 => [corner & 1, (corner >> 1) & 1, corner >> 2]);
const EDGES = CORNERS.flatMap((_, corner) => [1, 2, 4].filter((way) => (corner & way) === 0).map((way) => [corner, corner + way] as const));
const AROUND: readonly Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

interface Knot {
  readonly cell: Vec3;
  readonly sinks: number;
  readonly at: Vec3;
  readonly normal: Vec3;
}

function knotIn(cell: Vec3, shared: readonly Shared[], place: (node: Vec3) => Vec3): Knot {
  const heights = shared.map(heightOf);
  const crossings = EDGES.flatMap(([low, high]) => {
    const [below, above] = [heights[low]!, heights[high]!];
    if (below < 0 === above < 0) return [];
    const share = below / (below - above);
    return [add(CORNERS[low]!, scale(sub(CORNERS[high]!, CORNERS[low]!), share))];
  });
  const middle = scale(crossings.reduce((sum, at) => add(sum, at), [0, 0, 0] as Vec3), 1 / crossings.length);
  const climbs = ([0, 1, 2] as const).map((axis) => CORNERS.reduce((sum, corner, index) => {
    const beside = ([0, 1, 2] as const).reduce<number>((share, other) => (other === axis ? share : share * (corner[other] === 1 ? middle[other] : 1 - middle[other])), 1);
    return sum + shared[index]!.outside * beside * (corner[axis] === 1 ? 1 : -1);
  }, 0)) as unknown as Vec3;
  return { cell, sinks: shared.reduce((sum, { sinks }) => sum + sinks, 0) / shared.length, at: place(add(cell, middle)), normal: normalize(climbs) };
}

type Face = readonly [Knot, Knot, Knot];

interface OwnedFace {
  readonly knots: Face;
  readonly limb: number;
}

interface Net {
  readonly knots: ReadonlyMap<number, Knot>;
  readonly isInside: (node: Vec3) => boolean;
  readonly limbAt: (node: Vec3) => number;
}

function* netOver(skin: SkinAt, seeds: readonly Vec3[], wide: number, isOurs: (younger: number) => boolean, past: number): Patient<Net> {
  const place = (node: Vec3): Vec3 => scale(node, wide);
  const known = new Map<number, Shared>();
  const at = (node: Vec3): Shared => {
    const name = nameOf(node);
    const before = known.get(name);
    if (before) return before;
    const found = skin(place(node));
    known.set(name, found);
    return found;
  };
  const knots = new Map<number, Knot>();
  const seen = new Set<number>();
  const waiting = seeds.map((seed) => cellAt(seed, wide));
  let border: Vec3[] = [];
  let ring = 0;
  while (knots.size < LIMB_JOINS.most) {
    const cell = waiting.pop();
    if (!cell) {
      if (ring === past || border.length === 0) break;
      ring++;
      waiting.push(...border);
      border = [];
      continue;
    }
    const name = nameOf(cell);
    if (seen.has(name)) continue;
    seen.add(name);
    if (seen.size % LIMB_JOINS.atATime === 0) yield;
    const shared = CORNERS.map((corner) => at(add(cell, corner)));
    const inside = shared.reduce((count, one) => count + Number(heightOf(one) < 0), 0);
    if (inside === 0 || inside === shared.length) continue;
    knots.set(name, knotIn(cell, shared, place));
    const joined = shared.filter((one) => one.joined > 0);
    if (joined.length > 0) (joined.some(({ younger }) => isOurs(younger)) ? waiting : border).push(...AROUND.map((way) => add(cell, way)));
  }
  return { knots, isInside: (node) => heightOf(at(node)) < 0, limbAt: (node) => at(node).limb };
}

const AXES = [[0, 1, 2], [1, 2, 0], [2, 0, 1]] as const;
const stepAlong = (axis: number): Vec3 => [Number(axis === 0), Number(axis === 1), Number(axis === 2)];

function facesOf({ knots, isInside, limbAt }: Net): readonly OwnedFace[] {
  return [...knots.values()].flatMap(({ cell }) => AXES.flatMap(([axis, one, other]): readonly OwnedFace[] => {
    const isIn = isInside(cell);
    if (isIn === isInside(add(cell, stepAlong(axis)))) return [];
    const [back, aside] = [scale(stepAlong(one), -1), scale(stepAlong(other), -1)];
    const around = [cell, add(cell, back), add(add(cell, back), aside), add(cell, aside)].map((name) => knots.get(nameOf(name)));
    const [a, b, c, d] = isIn ? around : [...around].reverse();
    if (!a || !b || !c || !d) return [];
    const faces: readonly Face[] = distanceBetween(a.at, c.at) < distanceBetween(b.at, d.at) ? [[a, b, c], [a, c, d]] : [[b, c, d], [b, d, a]];
    return faces.map((face) => ({ knots: face, limb: limbAt(cell) }));
  }));
}

const FULL_TURN = 2 * Math.PI;
const JOINED_TURN = FULL_TURN / 2;

function cornerOn({ line }: FamilyLimb, { from, to }: Near, { at, normal, sinks }: Knot): JointCorner {
  const { piece, share } = nearestOn(line)(at, from, to);
  const ring = line.ringAt((piece + share) / (line.rings.length - 1));
  return { at, normal, sinks, heart: ring.at, angle: (turnToward(ring, sub(at, ring.at)) + FULL_TURN) % FULL_TURN, girth: ring.girth, along: ring.along };
}

function patchOn(line: RingedLine, faces: readonly Face[], cornerAt: (knot: Knot) => JointCorner): JointPatch {
  const corners: JointCorner[] = [];
  const known = new Map<Knot, readonly [before: number, past: number]>();
  const cornersOf = (knot: Knot): readonly [number, number] => {
    const before = known.get(knot);
    if (before) return before;
    const corner = cornerAt(knot);
    const made = [corners.length, corner.angle < JOINED_TURN ? corners.length + 1 : corners.length] as const;
    corners.push(corner);
    if (made[1] !== made[0]) corners.push({ ...corner, angle: corner.angle + FULL_TURN });
    known.set(knot, made);
    return made;
  };
  const triangles = faces.flatMap((face) => {
    const found = face.map(cornersOf);
    const angles = found.map(([corner]) => corners[corner]!.angle);
    const isPast = Math.max(...angles) - Math.min(...angles) > FULL_TURN / 2;
    return found.map(([corner, past]) => (isPast ? past : corner));
  });
  return { line, corners, triangles };
}

const classOf = (metres: number): number => Math.round(2 * Math.log2(metres));
const widthOf = (sort: number): number => 2 ** (sort / 2);

function comesNear(limbs: readonly FamilyLimb[], own: number, { at, girth }: LimbRing, nearAt: NearAt): boolean {
  return nearAt(at).some(({ limb, from, to }) => {
    if (limb === own) return false;
    const { line, form } = limbs[limb]!;
    const { metres, piece } = nearestOn(line)(at, from, to);
    const beside = line.rings[piece]!;
    return metres < beside.girth + mostRelief(form, { ...beside, stout: line.stout }) + girth + wideBetween(girth, beside.girth);
  });
}

function seedsOn(limbs: readonly FamilyLimb[], own: number, nearAt: NearAt, skin: SkinAt, wide: number): readonly Vec3[] {
  let last = -Infinity;
  return limbs[own]!.line.rings.flatMap((ring) => {
    const { at, across, over, girth, along } = ring;
    if (along - last < wide || !comesNear(limbs, own, ring, nearAt)) return [];
    last = along;
    return Array.from({ length: LIMB_JOINS.looks }, (_, side) => side).flatMap((side): readonly Vec3[] => {
      const turn = (side / LIMB_JOINS.looks) * FULL_TURN;
      const out = add(scale(across, Math.cos(turn)), scale(over, Math.sin(turn)));
      const spot = add(at, scale(out, girth));
      const shared = skin(spot);
      return shared.joined === 0 ? [] : [add(spot, scale(out, -heightOf(shared)))];
    });
  });
}

const isSeatedOn = ({ line }: FamilyLimb, seat: FamilyLimb): boolean => {
  if (line.stout < LIMB_JOINS.sharesMeshes * seat.line.stout) return false;
  const { metres, piece } = nearestOn(seat.line)(line.rings[0]!.at);
  return metres < seat.line.rings[piece]!.girth;
};

function* jointsOf(all: readonly FamilyLimb[], seenAt: SeenAt): Patient<readonly JointPatch[]> {
  const firstOf = (limb: FamilyLimb): number => seenOf(limb, seenAt)(limb.line.rings[0]!.at).first;
  const limbs = all.filter((limb) => stillJoins(limb.line.stout, limb.line.stout, firstOf(limb)) > 0);
  const alone = limbs.map((limb) => {
    const { line } = limb;
    const first = firstOf(limb);
    return classOf(line.stout * Math.min(LIMB_JOINS.meshes[1], Math.max(LIMB_JOINS.meshes[0], (LIMB_JOINS.pixels * first) / line.stout)));
  });
  const sorts = alone.map((sort, index) => limbs.reduce((finest, limb, other) => (alone[other]! < finest && isSeatedOn(limb, limbs[index]!) ? alone[other]! : finest), sort));
  const patches: JointPatch[] = [];
  const widest = widthOf(Math.max(...sorts.slice(1)));
  for (const sort of new Set(sorts.slice(1))) {
    const wide = widthOf(sort);
    const nearAt = nearBy(limbs, wide * LIMB_JOINS.block);
    const skin = sharedSkin(limbs, nearAt, seenAt);
    const seeds: Vec3[] = [];
    for (const index of limbs.keys()) {
      if (index === 0 || sorts[index] !== sort) continue;
      seeds.push(...seedsOn(limbs, index, nearAt, skin, wide));
      yield;
    }
    const faces = facesOf(yield* netOver(skin, seeds, wide, (younger) => sorts[younger] === sort, Math.ceil(widest / wide) - 1));
    yield;
    for (const [index, limb] of limbs.entries()) {
      const its = faces.filter((face) => face.limb === index).map(({ knots }) => knots);
      const stretchAt = (at: Vec3): Near => nearAt(at).find((near) => near.limb === index) ?? { limb: index, from: 0, to: limb.line.rings.length - 1 };
      if (its.length === 0) continue;
      patches.push(patchOn(limb.line, its, (knot) => cornerOn(limb, stretchAt(knot.at), knot)));
      yield;
    }
  }
  return patches;
}

const OUT_BLOCK = 0.5;

const drawnIn = (limbs: readonly FamilyLimb[], seenAt: SeenAt, most: LaidMost): readonly FamilyLimb[] => limbs.map((limb) => ({ ...limb, form: drawnForm(limb.line, limb.form, seenOf(limb, seenAt), limb.most ?? most) }));

export function createLimbFamily(): LimbFamily {
  const limbs: FamilyLimb[] = [];
  let closest: SkinAt | undefined;
  return {
    add: (limb) => {
      limbs.push(limb);
      closest = undefined;
    },
    joints: function* (seenAt, most) {
      return yield* jointsOf(drawnIn(limbs, seenAt, most), seenAt);
    },
    outside: (seenAt, most, elders = Infinity) => {
      const drawn = drawnIn(limbs, seenAt, most);
      const skin = sharedSkin(drawn, nearBy(drawn, OUT_BLOCK), seenAt);
      return (at, enough) => {
        const shared = skin(at, enough);
        return (shared.joined > 0 ? shared.elder : shared.limb) < elders ? heightOf(shared) : Infinity;
      };
    },
    outAt: (ring, plain, out) => {
      closest ??= sharedSkin(limbs.map(({ line, form }) => ({ line, form })), nearBy(limbs, OUT_BLOCK), () => CLOSEST);
      const farthest = mostSpread(ring.girth);
      let whole = 0;
      for (let step = 0; step < LIMB_JOINS.steps && whole < farthest; step++) {
        const { outside, joined } = closest(add(plain, scale(out, whole)));
        if (joined === 0 || Math.abs(outside) < LIMB_JOINS.near * ring.girth) break;
        whole = Math.min(farthest, Math.max(0, whole - outside));
      }
      return whole;
    },
  };
}
