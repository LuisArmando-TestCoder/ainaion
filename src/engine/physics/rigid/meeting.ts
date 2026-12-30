/** @central Where two shapes meet. Everything comes down to one question, how deep a line lies in a box, and one more for two round things. How deep a point lies in a box grows and shrinks without a second dip along any line, so the deepest place of a line is found by narrowing it down, whether the line passes beside the box, along it or through it. Two boxes meet in boxes.ts. */
import { nearestOn } from '../../math/capsule.ts';
import { rotateByQuaternion } from '../../math/dual-quaternion.ts';
import { undone } from '../../math/quaternion.ts';
import { add, anyPerpendicular, distanceBetween, dot, length, mix, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { boxMeetsBox } from './boxes.ts';
import { type BoxPart, middleOf, type Part, reachOf, type RoundPart } from './shape.ts';

export const SOLIDS_MEET = { narrowings: 18, sameSpot: 1e-3, thinnest: 1e-9 } as const;

export interface Meeting {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly gap: number;
  readonly feature: number;
}

type Line = readonly [Vec3, Vec3];

interface InBox {
  readonly point: Vec3;
  readonly normal: Vec3;
  readonly gap: number;
}

const GOLDEN = (Math.sqrt(5) - 1) / 2;
const FEATURES_PER_PAIR = 64;

function depthIn([a, b, c]: Vec3, [x, y, z]: Vec3): number {
  const [over, up, along] = [Math.abs(x) - a, Math.abs(y) - b, Math.abs(z) - c];
  const [p, q, r] = [Math.max(0, over), Math.max(0, up), Math.max(0, along)];
  return Math.sqrt(p * p + q * q + r * r) + Math.min(0, Math.max(over, up, along));
}

function deepestShare(half: Vec3, [from, to]: Line): number {
  if (distanceBetween(from, to) < SOLIDS_MEET.thinnest) return 0;
  const depthAt = (share: number): number => depthIn(half, mix(from, to, share));
  let [low, high] = [0, 1];
  let [left, right] = [1 - GOLDEN, GOLDEN];
  let [atLeft, atRight] = [depthAt(left), depthAt(right)];
  for (let narrowing = 0; narrowing < SOLIDS_MEET.narrowings; narrowing++) {
    if (atLeft <= atRight) {
      [high, right, atRight] = [right, left, atLeft];
      left = high - GOLDEN * (high - low);
      atLeft = depthAt(left);
    } else {
      [low, left, atLeft] = [left, right, atRight];
      right = low + GOLDEN * (high - low);
      atRight = depthAt(right);
    }
  }
  return [0, 1, (low + high) / 2].reduce((best, share) => (depthAt(share) < depthAt(best) ? share : best));
}

function faceAxis(half: Vec3, point: Vec3): number | null {
  const over = point.map((value, axis) => Math.abs(value) - half[axis]!);
  const outside = over.filter((value) => value > SOLIDS_MEET.thinnest).length;
  return outside > 1 ? null : over.indexOf(Math.max(...over));
}

function overFace(half: Vec3, [from, to]: Line, axis: number): readonly [number, number] {
  const way = sub(to, from);
  return [0, 1, 2].filter((each) => each !== axis).reduce<readonly [number, number]>(([low, high], each) => {
    if (Math.abs(way[each]!) < SOLIDS_MEET.thinnest) return [low, high];
    const [one, other] = [(-half[each]! - from[each]!) / way[each]!, (half[each]! - from[each]!) / way[each]!];
    return [Math.max(low, Math.min(one, other)), Math.min(high, Math.max(one, other))];
  }, [0, 1]);
}

function lineInBox(half: Vec3, line: Line): readonly InBox[] {
  const share = deepestShare(half, line);
  const point = mix(...line, share);
  const axis = faceAxis(half, point);
  if (axis === null) {
    const out = point.map((value, each) => Math.sign(value) * Math.max(0, Math.abs(value) - half[each]!)) as unknown as Vec3;
    const gap = length(out);
    return [{ point, normal: scale(out, 1 / gap), gap }];
  }
  const side = point[axis]! < 0 ? -1 : 1;
  const normal = [0, 1, 2].map((each) => (each === axis ? side : 0)) as unknown as Vec3;
  const [low, high] = overFace(half, line, axis);
  const shares = high - low > SOLIDS_MEET.sameSpot ? [low, high] : [share];
  return shares.map((each) => {
    const on = mix(...line, each);
    return { point: on, normal, gap: side * on[axis]! - half[axis]! };
  });
}

const intoBox = ({ at, turn }: BoxPart, point: Vec3): Vec3 => rotateByQuaternion(undone(turn), sub(point, at));
const outOfBox = ({ at, turn }: BoxPart, point: Vec3): Vec3 => add(at, rotateByQuaternion(turn, point));

function lineMeetsBox(line: Line, radius: number, within: BoxPart, feature: number): readonly Meeting[] {
  const local: Line = [intoBox(within, line[0]), intoBox(within, line[1])];
  return lineInBox(within.half, local).map(({ point, normal, gap }, index) => ({
    at: outOfBox(within, sub(point, scale(normal, (gap + radius) / 2))),
    normal: rotateByQuaternion(within.turn, normal),
    gap: gap - radius,
    feature: feature + index,
  }));
}

const flipped = (meeting: Meeting): Meeting => ({ ...meeting, normal: scale(meeting.normal, -1) });

function sharesNearest([a, b]: Line, [c, d]: Line): number {
  const [along, across, apart] = [sub(b, a), sub(d, c), sub(a, c)];
  const [aa, bb, ab] = [dot(along, along), dot(across, across), dot(along, across)];
  if (aa < SOLIDS_MEET.thinnest) return 0;
  const spread = aa * bb - ab * ab;
  const free = spread > SOLIDS_MEET.thinnest ? (ab * dot(across, apart) - bb * dot(along, apart)) / spread : 0.5;
  const onOther = bb < SOLIDS_MEET.thinnest ? 0 : Math.max(0, Math.min(1, (dot(across, apart) + ab * Math.max(0, Math.min(1, free))) / bb));
  return Math.max(0, Math.min(1, (ab * onOther - dot(along, apart)) / aa));
}

function roundMeetsRound(one: RoundPart, other: RoundPart): readonly Meeting[] {
  const nearest = mix(one.from, one.to, sharesNearest([one.from, one.to], [other.from, other.to]));
  const spots = [nearest, one.from, one.to, nearestOn(one, other.from), nearestOn(one, other.to)];
  return spots.flatMap((spot, feature) => {
    if (spots.slice(0, feature).some((earlier) => distanceBetween(earlier, spot) < SOLIDS_MEET.sameSpot)) return [];
    const facing = nearestOn(other, spot);
    const way = sub(facing, spot);
    const metres = length(way);
    const normal = metres > SOLIDS_MEET.thinnest ? scale(way, 1 / metres) : anyPerpendicular(sub(one.to, one.from));
    const gap = metres - one.radius - other.radius;
    return [{ at: add(spot, scale(normal, one.radius + gap / 2)), normal, gap, feature }];
  });
}

function partsMeet(one: Part, other: Part): readonly Meeting[] {
  if (one.kind === 'box') return other.kind === 'box' ? boxMeetsBox(one, other) : lineMeetsBox([other.from, other.to], other.radius, one, 0);
  return other.kind === 'box' ? lineMeetsBox([one.from, one.to], one.radius, other, 0).map(flipped) : roundMeetsRound(one, other);
}

export function meetingsOf(ones: readonly Part[], others: readonly Part[], within: number): readonly Meeting[] {
  return ones.flatMap((one, row) =>
    others.flatMap((other, column) => {
      if (distanceBetween(middleOf(one), middleOf(other)) > reachOf(one) + reachOf(other) + within) return [];
      const pair = (row * others.length + column) * FEATURES_PER_PAIR;
      return partsMeet(one, other).filter(({ gap }) => gap < within).map((meeting) => ({ ...meeting, feature: meeting.feature + pair }));
    }),
  );
}
