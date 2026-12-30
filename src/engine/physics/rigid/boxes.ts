/** @central How two boxes meet. Of all the ways that could hold them apart, the six faces and the nine crossings of their edges, the one along which they are farthest from each other is the way they touch. If that is a face, the face of the other box that looks at it is cut to its outline and every corner that is left is a contact, so a box stands on another as firmly as on the ground. If it is a crossing of edges they touch in one point. A face is preferred unless an edge is clearly better, or a resting box would flicker between the two. */
import { rotateByQuaternion } from '../../math/dual-quaternion.ts';
import { add, cross, dot, length, mix, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { BoxPart } from './shape.ts';

export const BOXES = { edgeBetterBy: 0.004, sameWay: 1e-3 } as const;

export interface BoxMeeting {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly gap: number;
  readonly feature: number;
}

interface Framed {
  readonly at: Vec3;
  readonly half: Vec3;
  readonly axes: readonly [Vec3, Vec3, Vec3];
}

interface Way {
  readonly normal: Vec3;
  readonly gap: number;
}

interface FaceWay extends Way {
  readonly owner: 0 | 1;
  readonly axis: number;
}

interface EdgeWay extends Way {
  readonly ofOne: number;
  readonly ofOther: number;
}

const FIRST_EDGE_FEATURE = 48;
const FEATURES_PER_FACE = 8;

const framed = ({ at, half, turn }: BoxPart): Framed => ({ at, half, axes: [rotateByQuaternion(turn, [1, 0, 0]), rotateByQuaternion(turn, [0, 1, 0]), rotateByQuaternion(turn, [0, 0, 1])] });

const halfAlong = ({ half, axes }: Framed, way: Vec3): number => Math.abs(dot(axes[0], way)) * half[0] + Math.abs(dot(axes[1], way)) * half[1] + Math.abs(dot(axes[2], way)) * half[2];

function wayAlong(one: Framed, other: Framed, axis: Vec3): Way {
  const apart = dot(sub(other.at, one.at), axis);
  return { normal: apart < 0 ? scale(axis, -1) : axis, gap: Math.abs(apart) - halfAlong(one, axis) - halfAlong(other, axis) };
}

const widest = <Kind extends Way>(ways: readonly Kind[]): Kind | undefined => ways.reduce<Kind | undefined>((best, way) => (best && best.gap >= way.gap ? best : way), undefined);

const faceWays = (one: Framed, other: Framed): readonly FaceWay[] => ([0, 1] as const).flatMap((owner) => (owner === 0 ? one : other).axes.map((axis, index) => ({ ...wayAlong(one, other, axis), owner, axis: index })));

const edgeWays = (one: Framed, other: Framed): readonly EdgeWay[] =>
  one.axes.flatMap((a, ofOne) =>
    other.axes.flatMap((b, ofOther) => {
      const across = cross(a, b);
      const size = length(across);
      return size < BOXES.sameWay ? [] : [{ ...wayAlong(one, other, scale(across, 1 / size)), ofOne, ofOther }];
    }),
  );

function cut(outline: readonly Vec3[], way: Vec3, most: number): readonly Vec3[] {
  return outline.flatMap((corner, index) => {
    const next = outline[(index + 1) % outline.length]!;
    const [here, there] = [dot(corner, way) - most, dot(next, way) - most];
    const kept = here <= 0 ? [corner] : [];
    return here * there < 0 ? [...kept, mix(corner, next, here / (here - there))] : kept;
  });
}

function faceToward({ at, half, axes }: Framed, way: Vec3): readonly Vec3[] {
  const facing = axes.map((axis) => dot(axis, way));
  const axis = facing.reduce((best, value, index) => (Math.abs(value) > Math.abs(facing[best]!) ? index : best), 0);
  const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
  const middle = add(at, scale(axes[axis]!, Math.sign(facing[axis]!) * half[axis]!));
  return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => add(middle, add(scale(axes[u]!, a! * half[u]!), scale(axes[v]!, b! * half[v]!))));
}

function onFace(one: Framed, other: Framed, { owner, axis, normal }: FaceWay): readonly BoxMeeting[] {
  const [holder, guest, outward] = owner === 0 ? [one, other, normal] : [other, one, scale(normal, -1)];
  const surface = dot(holder.at, outward) + holder.half[axis]!;
  const outline = [(axis + 1) % 3, (axis + 2) % 3].reduce<readonly Vec3[]>((face, side) => {
    const way = holder.axes[side]!;
    const middle = dot(holder.at, way);
    return cut(cut(face, way, middle + holder.half[side]!), scale(way, -1), holder.half[side]! - middle);
  }, faceToward(guest, scale(outward, -1)));
  return outline.map((corner, index) => {
    const gap = dot(corner, outward) - surface;
    return { at: sub(corner, scale(outward, gap / 2)), normal, gap, feature: (owner * 3 + axis) * FEATURES_PER_FACE + index };
  });
}

function edgeMiddle({ at, half, axes }: Framed, along: number, way: Vec3): Vec3 {
  return axes.reduce((spot, axis, index) => (index === along ? spot : add(spot, scale(axis, Math.sign(dot(axis, way)) * half[index]!))), at);
}

function onEdges(one: Framed, other: Framed, { ofOne, ofOther, normal, gap }: EdgeWay): readonly BoxMeeting[] {
  const [a, b] = [one.axes[ofOne]!, other.axes[ofOther]!];
  const [from, to] = [edgeMiddle(one, ofOne, normal), edgeMiddle(other, ofOther, scale(normal, -1))];
  const [apart, together] = [sub(to, from), dot(a, b)];
  const share = (dot(apart, a) - dot(apart, b) * together) / (1 - together ** 2);
  return [{ at: add(add(from, scale(a, share)), scale(normal, gap / 2)), normal, gap, feature: FIRST_EDGE_FEATURE + ofOne * 3 + ofOther }];
}

export function boxMeetsBox(onePart: BoxPart, otherPart: BoxPart): readonly BoxMeeting[] {
  const [one, other] = [framed(onePart), framed(otherPart)];
  const face = widest(faceWays(one, other))!;
  const edge = widest(edgeWays(one, other));
  return edge && edge.gap > face.gap + BOXES.edgeBetterBy ? onEdges(one, other, edge) : onFace(one, other, face);
}
