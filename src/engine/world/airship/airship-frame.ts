/** @central The space an airship is built in. It is bent as the planet is: every floor lies level under whoever walks it, from the nose to the tail, because x is a way around the planet and y a height over it. `aboard` and `ashore` turn places of the world into places of the ship and back. The hull is told by `hullAt`, and `windowGauge` tells which spots of it are glass: below one is clear. `airshipSpaceWgsl` hands the very same shape to the graphics card. */
import { add, cross, dot, normalize, scale, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { f, vec3 } from '../../math/wgsl-values.ts';
import type { AirshipWish } from './airship-measures.ts';

export interface Airship {
  readonly wish: AirshipWish;
  readonly radius: number;
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly aside: Vec3;
}

export interface HullSection {
  readonly axis: number;
  readonly over: number;
  readonly aside: number;
}

export function airshipAt(at: Vec3, radius: number, toward: Vec3, wish: AirshipWish): Airship {
  const up = normalize(at);
  const ahead = normalize(tangentPart(toward, up));
  return { wish, radius, up, ahead, aside: cross(ahead, up) };
}

export function aboard({ up, ahead, aside, radius }: Pick<Airship, 'up' | 'ahead' | 'aside' | 'radius'>, world: Vec3): Vec3 {
  const [along, over] = [dot(world, ahead), dot(world, up)];
  return [Math.atan2(along, over) * radius, Math.hypot(along, over) - radius, dot(world, aside)];
}

export function ashore({ up, ahead, aside, radius }: Pick<Airship, 'up' | 'ahead' | 'aside' | 'radius'>, [x, y, z]: Vec3): Vec3 {
  const turn = x / radius;
  return add(scale(add(scale(up, Math.cos(turn)), scale(ahead, Math.sin(turn))), radius + y), scale(aside, z));
}

export function hullShareAt({ hull }: Pick<AirshipWish, 'hull'>, x: number): number {
  const { nose, widest, tail, stalk, rounds, blunt, tapers } = hull;
  if (x > nose || x < tail) return 0;
  if (x > widest) return (1 - ((x - widest) / (nose - widest)) ** blunt[0]) ** blunt[1];
  const behind = (widest - x) / (widest - tail);
  return stalk * Math.sqrt(1 - behind ** rounds) + (1 - stalk) * (1 - behind ** tapers[0]) ** tapers[1];
}

export const axisAt = ({ hull: { lifts } }: Pick<AirshipWish, 'hull'>, x: number): number => lifts.by * Math.max(0, Math.abs(x) - lifts.from) ** 2;

export function hullAt(wish: Pick<AirshipWish, 'hull'>, x: number): HullSection {
  const share = hullShareAt(wish, x);
  return { axis: axisAt(wish, x), over: share * wish.hull.over, aside: share * wish.hull.aside };
}

export function hullSideAt(wish: Pick<AirshipWish, 'hull'>, x: number, y: number): number {
  const { axis, over, aside } = hullAt(wish, x);
  return over === 0 ? 0 : aside * Math.sqrt(Math.max(0, 1 - ((y - axis) / over) ** 2));
}

export function isInHull(wish: Pick<AirshipWish, 'hull'>, [x, y, z]: Vec3): boolean {
  const { axis, over, aside } = hullAt(wish, x);
  return over > 0 && ((y - axis) / over) ** 2 + (z / aside) ** 2 < 1;
}

export function isInGondola({ halls: { arcade }, bay, storey, gondola }: AirshipWish, [x, y, z]: Vec3, spare = 0): boolean {
  const [first, last] = arcade.bays;
  return x > first * bay - spare && x < (last + 1) * bay + spare && y > arcade.floor - spare && y < arcade.floor + storey + spare && Math.abs(z) < gondola.sides[1] + spare;
}

export const airshipSpaceWgsl = ({ wish, radius, up, ahead, aside }: Airship): string => {
  const { hull, windows: { great, low, crown, nose } } = wish;
  const row = (called: string, { every, half, tall, middle, between }: typeof great | typeof low): string => `
fn ${called}(q: vec3f) -> f32 {
  if (q.x < ${f(between[0])} || q.x > ${f(between[1])}) {
    return 9.0;
  }
  let along = q.x - (floor(q.x / ${f(every)}) + 0.5) * ${f(every)};
  return length(vec2f(along / ${f(half)}, (q.y - ${f(middle)}) / ${f(tall)}));
}
`;
  return `
const SHIP_UP = ${vec3([...up])};
const SHIP_AHEAD = ${vec3([...ahead])};
const SHIP_ASIDE = ${vec3([...aside])};
const SHIP_RADIUS = ${f(radius)};

fn shipOver(x: f32) -> vec3f {
  let turn = x / SHIP_RADIUS;
  return SHIP_UP * cos(turn) + SHIP_AHEAD * sin(turn);
}

fn shipAlong(x: f32) -> vec3f {
  let turn = x / SHIP_RADIUS;
  return SHIP_AHEAD * cos(turn) - SHIP_UP * sin(turn);
}

fn ashore(q: vec3f) -> vec3f {
  return shipOver(q.x) * (SHIP_RADIUS + q.y) + SHIP_ASIDE * q.z;
}

fn ashoreWay(x: f32, way: vec3f) -> vec3f {
  return shipAlong(x) * way.x + shipOver(x) * way.y + SHIP_ASIDE * way.z;
}

fn aboard(world: vec3f) -> vec3f {
  let flat = vec2f(dot(world, SHIP_AHEAD), dot(world, SHIP_UP));
  return vec3f(atan2(flat.x, flat.y) * SHIP_RADIUS, length(flat) - SHIP_RADIUS, dot(world, SHIP_ASIDE));
}

fn aboardWay(x: f32, way: vec3f) -> vec3f {
  return vec3f(dot(way, shipAlong(x)), dot(way, shipOver(x)), dot(way, SHIP_ASIDE));
}

fn hullShare(x: f32) -> f32 {
  let before = clamp((x - ${f(hull.widest)}) / ${f(hull.nose - hull.widest)}, 0.0, 1.0);
  let behind = clamp((${f(hull.widest)} - x) / ${f(hull.widest - hull.tail)}, 0.0, 1.0);
  let blunt = pow(max(1.0 - pow(before, ${f(hull.blunt[0])}), 0.0), ${f(hull.blunt[1])});
  let tapered = ${f(hull.stalk)} * sqrt(max(1.0 - pow(behind, ${f(hull.rounds)}), 0.0)) + ${f(1 - hull.stalk)} * pow(max(1.0 - pow(behind, ${f(hull.tapers[0])}), 0.0), ${f(hull.tapers[1])});
  return select(tapered, blunt, x > ${f(hull.widest)});
}

fn hullAxis(x: f32) -> f32 {
  let past = max(abs(x) - ${f(hull.lifts.from)}, 0.0);
  return past * past * ${f(hull.lifts.by)};
}

fn hullGauge(q: vec3f) -> f32 {
  let share = max(hullShare(q.x), 1e-4);
  return length(vec2f((q.y - hullAxis(q.x)) / ${f(hull.over)}, q.z / ${f(hull.aside)})) / share + select(0.0, 9.0, q.x > ${f(hull.nose)} || q.x < ${f(hull.tail)});
}
${row('greatWindow', great)}${row('lowWindow', low)}
fn crownWindow(q: vec3f) -> f32 {
  if (q.x < ${f(crown.between[0])} || q.x > ${f(crown.between[1])} || q.y < hullAxis(q.x)) {
    return 9.0;
  }
  let along = q.x - (floor(q.x / ${f(crown.every)}) + 0.5) * ${f(crown.every)};
  return length(vec2f(along, q.z)) / ${f(crown.half)};
}

fn windowGauge(q: vec3f) -> f32 {
  return min(min(greatWindow(q), lowWindow(q)), min(crownWindow(q), 1.0 + (${f(nose)} - q.x) / 60.0));
}
`;
};
