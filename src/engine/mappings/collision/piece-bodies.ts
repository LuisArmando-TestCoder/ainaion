/** @central The bodies of what a hand lays, by the same descriptions its mesh is laid from (mappings/geometry): `slabOf` is a flat outline with a thickness and perhaps a hole, as a plate, a pane or a page is; `raisedOf` a stone or panel that stands out of its bed with its edges broken; `rodOf` a rod or cord of any bend, ends cut, and `boulderOf` a stone struck to shape. */
import { type Boulder, blowsOf, BOULDER, type Box, highOn, type Plate, type PlainLimb, type Raised } from '../geometry/index.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { bounded, hulled, hullRound, type LayeredBody } from './body.ts';
import { placed } from './joining.ts';
import { BODY_SHAPES, boxOf, drawnOf, metresFromOutline, type Outline } from './shapes.ts';

interface Plane {
  readonly foot: Vec3;
  readonly across: Vec3;
  readonly over: Vec3;
  readonly out: Vec3;
}

const planeOf = (outline: readonly Vec3[], out: Vec3): Plane => {
  const foot = outline[0]!;
  const across = normalize(sub(outline[1]!, foot));
  return { foot, across, over: normalize(cross(out, across)), out };
};

const onPlane = ({ foot, across, over }: Plane, at: Vec3): readonly [number, number] => {
  const away = sub(at, foot);
  return [dot(away, across), dot(away, over)];
};

const metresPast = (aside: number, along: number): number => Math.hypot(Math.max(0, aside), Math.max(0, along)) + Math.min(0, Math.max(aside, along));

export function slabOf({ outer, inner, thick }: Pick<Plate, 'outer' | 'inner' | 'thick'>): LayeredBody {
  const half = length(thick) / 2;
  const plane = planeOf(outer, normalize(thick));
  const flat = (outline: readonly Vec3[]): Outline => outline.map((at) => onPlane(plane, at));
  const [edge, hole] = [flat(outer), inner && flat(inner)];
  return hulled(hullRound([...outer, ...outer.map((at) => add(at, thick))]), (at) => {
    const [across, over] = onPlane(plane, at);
    const aside = Math.max(metresFromOutline(edge, across, over), hole ? -metresFromOutline(hole, across, over) : -Infinity);
    return metresPast(aside, Math.abs(dot(sub(at, plane.foot), plane.out) - half) - half);
  });
}

export function raisedOf(piece: Raised): LayeredBody {
  const { outline, out, rise } = piece;
  const plane = planeOf(outline, out);
  const edge: Outline = outline.map((at) => onPlane(plane, at));
  const highAt = highOn(piece);
  return hulled(hullRound([...outline, ...outline.map((at) => add(at, scale(out, rise)))]), (at) => {
    const [across, over] = onPlane(plane, at);
    const up = dot(sub(at, plane.foot), out);
    return Math.max(metresFromOutline(edge, across, over), -up, (up - highAt(at)) * BODY_SHAPES.slantsBy);
  });
}

interface Joint {
  readonly from: Vec3;
  readonly way: Vec3;
  readonly long: number;
  readonly girth: number;
  readonly widens: number;
  readonly slants: number;
  readonly starts: boolean;
  readonly ends: boolean;
}

function jointsOf({ points, girths }: PlainLimb): readonly Joint[] {
  return points.slice(1).flatMap((to, nth): readonly Joint[] => {
    const from = points[nth]!;
    const long = distanceBetween(from, to);
    if (long < BODY_SHAPES.leastLong) return [];
    const widens = (girths[nth + 1]! - girths[nth]!) / long;
    return [{ from, way: scale(sub(to, from), 1 / long), long, girth: girths[nth]!, widens, slants: 1 / Math.hypot(1, widens), starts: nth === 0, ends: nth === points.length - 2 }];
  });
}

function pastJoint({ from, way, long, girth, widens, slants, starts, ends }: Joint, at: Vec3): number {
  const away = sub(at, from);
  const along = dot(away, way);
  const on = Math.max(0, Math.min(long, along));
  const round = (distanceBetween(away, scale(way, on)) - girth - widens * on) * slants;
  return Math.max(round, starts ? -along : -Infinity, ends ? along - long : -Infinity);
}

export function rodOf(limb: PlainLimb): LayeredBody {
  let joints: readonly Joint[] | undefined;
  return hulled(hullRound(limb.points, Math.max(...limb.girths)), (at) => {
    joints ??= jointsOf(limb);
    return joints.reduce((least, joint) => Math.min(least, pastJoint(joint, at)), Infinity);
  });
}

export function poleOf(from: Vec3, to: Vec3, radius: number, { sides, across }: { readonly sides: number; readonly across: Vec3 }): LayeredBody {
  const along = normalize(sub(to, from));
  const outline = Array.from({ length: sides }, (_, nth) => (nth / sides) * 2 * Math.PI).map((turn) => [Math.cos(turn) * radius, Math.sin(turn) * radius] as const);
  return placed(drawnOf(outline, distanceBetween(from, to) / 2), { at: scale(add(from, to), 0.5), ahead: across, up: cross(along, across), size: 1 });
}

export function boulderOf({ at: heart, half, axes, own }: Boulder): LayeredBody {
  const blows = blowsOf(own);
  const thinnest = Math.min(...half);
  return bounded(heart, length(half), (at) => {
    const away = sub(at, heart);
    const on = axes.map((axis, nth) => dot(away, axis) / half[nth]!) as unknown as Vec3;
    const egg = on.reduce((sum, each) => sum + Math.abs(each) ** BOULDER.bulge, 0) ** (1 / BOULDER.bulge);
    return blows.reduce((most, { way, until }) => Math.max(most, dot(on, way) - until), egg - 1) * thinnest;
  });
}

export const blockOf = ({ low, high }: Box, round = 0): LayeredBody => boxOf(scale(add(low, high), 0.5), scale(sub(high, low), 0.5), round);
