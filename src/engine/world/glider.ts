/** @central The staff glider in metres, and how it folds. z runs from the tail of the staff to its head, y up, x to the side the rig calls right. Each wing is two paper fans: one opens round the shoulder on the staff, the other round the wrist at the end of the arm. Cloth between two ribs is pleated, and a pleat only turns about its creases, so nothing stretches while it opens. Shut, the ribs lie side by side round the staff and become its casing, with the cloth rolled beneath them. `openingOf` holds the order in which the panels open. */
import { add, cross, dot, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';

const DEGREE = Math.PI / 180;

export const GLIDER = {
  tail: -1,
  head: 1,
  core: 0.0165,
  casing: 0.031,
  shoulder: { across: 0.016, at: 0.55 },
  arm: 1.42,
  armOpens: 100 * DEGREE,
  innerRibs: [1.36, 1.46, 1.47, 1.45, 1.42],
  outerOpens: 84 * DEGREE,
  outerRibs: [1.12, 1.27, 1.38, 1.43, 1.4],
  dihedral: 7 * DEGREE,
  tailFan: { at: -0.94, ribs: [0.62, 0.66, 0.6], opens: 52 * DEGREE },
  pleats: 8,
  slack: 1.03,
  scallop: 0.07,
  bar: { hangsFrom: 0.52, at: [0.3, -0.6, 0.62], thick: 0.0125, grips: 0.2 },
  rest: { hangsFrom: -0.6, drops: [0, -0.47, -0.8], halfWide: 0.17, thick: 0.011 },
} as const;

export const GLIDER_ROW = { turn: 0, at: 4, spread: 7, load: 8, pace: 9, spin: 10, shown: 11 } as const;
export const GLIDER_ROW_FLOATS = 12;

export type WingSide = 1 | -1;
export type FanName = 'inner' | 'outer' | 'tail';

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const eased = (value: number): number => clamp01(value) ** 2 * (3 - 2 * clamp01(value));
const within = (spread: number, from: number, to: number): number => eased((spread - from) / (to - from));

export const OPENING_OF_WINGS = {
  leads: 0.05,
  bar: [0, 0.3],
  rest: [0.08, 0.36],
  inner: { from: 0.12, eachLater: 0.085, takes: 0.24 },
  swings: [0.3, 0.68],
  outer: { from: 0.52, eachLater: 0.075, takes: 0.2 },
  tailSwings: [0.42, 0.74],
  tail: { from: 0.7, eachLater: 0.08, takes: 0.18 },
  unrolls: 0.3,
} as const;

export interface WingOpening {
  readonly inner: readonly number[];
  readonly swing: number;
  readonly outer: readonly number[];
  readonly tailSwing: number;
  readonly tail: readonly number[];
}

export function openingOf(spread: number, side: WingSide): WingOpening {
  const late = side === 1 ? 0 : OPENING_OF_WINGS.leads;
  const own = clamp01((spread - late) / (1 - OPENING_OF_WINGS.leads));
  const panel = ({ from, eachLater, takes }: { readonly from: number; readonly eachLater: number; readonly takes: number }, order: number): number => within(own, from + order * eachLater, from + order * eachLater + takes);
  const innerPanels = GLIDER.innerRibs.length - 1;
  return {
    inner: Array.from({ length: innerPanels }, (_, index) => panel(OPENING_OF_WINGS.inner, innerPanels - 1 - index)),
    swing: within(own, OPENING_OF_WINGS.swings[0], OPENING_OF_WINGS.swings[1]),
    outer: Array.from({ length: GLIDER.outerRibs.length - 1 }, (_, index) => panel(OPENING_OF_WINGS.outer, index)),
    tailSwing: within(own, OPENING_OF_WINGS.tailSwings[0], OPENING_OF_WINGS.tailSwings[1]),
    tail: Array.from({ length: GLIDER.tailFan.ribs.length - 1 }, (_, index) => panel(OPENING_OF_WINGS.tail, index)),
  };
}

export interface GliderRib {
  readonly angle: number;
  readonly length: number;
  readonly roll: number;
}

export interface Fan {
  readonly name: FanName;
  readonly side: WingSide;
  readonly pivot: readonly [out: number, along: number];
  readonly ribs: readonly GliderRib[];
  readonly sector: number;
  readonly rolled: number;
  readonly rollRadius: readonly [from: number, to: number];
  readonly sinks: number;
  readonly rises: number;
}

const summed = (shares: readonly number[], whole: number): readonly number[] => shares.reduce<number[]>((angles, share) => [...angles, angles[angles.length - 1]! + (share * whole) / shares.length], [0]);
const along = (angle: number): readonly [number, number] => [Math.sin(angle), -Math.cos(angle)];
const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

const HALF_TURN = Math.PI;
const SLATS = GLIDER.outerRibs.length + 1;
const slatRoll = (slat: number): number => ((slat + 0.5) / SLATS) * HALF_TURN;

export interface Wing {
  readonly inner: Fan;
  readonly outer: Fan;
  readonly tail: Fan;
}

export function wingAt(spread: number, side: WingSide): Wing {
  const { inner, swing, outer, tailSwing, tail } = openingOf(spread, side);
  const { shoulder, arm, armOpens, outerOpens, casing, core, dihedral, tailFan } = GLIDER;
  const angles = summed(inner, armOpens);
  const armAngle = angles[angles.length - 1]!;
  const isOut = clamp01(armAngle / (armOpens * OPENING_OF_WINGS.unrolls));
  const [out, run] = along(armAngle);
  const wrist = [shoulder.across + out * arm, shoulder.at + run * arm] as const;
  const swung = armAngle + Math.PI + swing * (Math.PI - armAngle);
  const fingers = summed(outer, outerOpens);
  const outerOut = clamp01((swing + mean(outer)) / OPENING_OF_WINGS.unrolls) * eased(isOut);
  const rises = Math.tan(dihedral) * eased(isOut);
  const tailOut = clamp01((tailSwing + mean(tail)) / OPENING_OF_WINGS.unrolls);
  const tailAngles = summed(tail, tailFan.opens);
  return {
    inner: { name: 'inner', side, pivot: [shoulder.across, shoulder.at], ribs: GLIDER.innerRibs.map((length, rib) => ({ angle: angles[rib]!, length, roll: rib === GLIDER.innerRibs.length - 1 ? slatRoll(SLATS - 1) : (rib / GLIDER.innerRibs.length) * HALF_TURN })), sector: armOpens / inner.length, rolled: 1 - eased(isOut), rollRadius: [core + 0.002, core + 0.006], sinks: 0, rises },
    outer: { name: 'outer', side, pivot: wrist, ribs: GLIDER.outerRibs.map((length, rib) => ({ angle: swung + fingers[rib]!, length, roll: slatRoll(rib) })), sector: outerOpens / outer.length, rolled: 1 - outerOut, rollRadius: [core + 0.007, casing - 0.006], sinks: 0.016 * outerOut, rises },
    tail: { name: 'tail', side, pivot: [0.004, tailFan.at], ribs: tailFan.ribs.map((length, rib) => ({ angle: Math.PI + tailSwing * Math.PI + tailAngles[rib]!, length, roll: ((rib + 0.5) / tailFan.ribs.length) * HALF_TURN })), sector: tailFan.opens / tail.length, rolled: 1 - eased(tailOut), rollRadius: [core * 0.35, core * 0.75], sinks: 0, rises: 0 },
  };
}

export function inFrame({ side, rises, sinks }: Fan, out: number, height: number, run: number): Vec3 {
  const lean = 1 / Math.sqrt(1 + rises * rises);
  return [side * (out - height * rises) * lean, (out * rises + height) * lean - sinks, run];
}

function rolledAt({ side, pivot, ribs, name }: Fan, reach: number, roll: number, radius: number): Vec3 {
  const forward = name === 'inner' ? -1 : 1;
  const start = name === 'outer' ? GLIDER.shoulder.at - GLIDER.arm : pivot[1];
  const shut = name === 'tail' ? 1 : forward;
  return [side * Math.sin(roll) * radius, Math.cos(roll) * radius, start + shut * Math.min(reach, ribs[0]!.length + 1)];
}

export function ribPoint(fan: Fan, rib: number, reach: number): Vec3 {
  const { angle, roll } = fan.ribs[rib]!;
  const [out, run] = along(angle);
  const open = inFrame(fan, fan.pivot[0] + out * reach, 0, fan.pivot[1] + run * reach);
  if (fan.rolled <= 0) return open;
  const isSlat = fan.name === 'outer' || (fan.name === 'inner' && rib === fan.ribs.length - 1);
  return mix(open, rolledAt(fan, reach, roll, isSlat ? GLIDER.casing - 0.003 : fan.rollRadius[0]), fan.rolled);
}

export const CREASES = GLIDER.pleats * 2;

export function creaseAt(fan: Fan, panel: number, crease: number): { readonly out: number; readonly run: number; readonly height: number } {
  const [from, to] = [fan.ribs[panel]!, fan.ribs[panel + 1]!];
  const shut = (to.angle - from.angle) / CREASES;
  const flat = (fan.sector * GLIDER.slack) / CREASES;
  const lift = crease % 2 === 0 ? 0 : Math.acos(Math.min(1, Math.cos(flat) / Math.cos(shut)));
  const [out, run] = along(from.angle + shut * crease);
  return { out: out * Math.cos(lift), run: run * Math.cos(lift), height: Math.sin(lift) };
}

export function clothReach(fan: Fan, panel: number, crease: number): number {
  const across = crease / CREASES;
  const [from, to] = [fan.ribs[panel]!.length, fan.ribs[panel + 1]!.length];
  return from + (to - from) * across - GLIDER.scallop * Math.sin(Math.PI * across) * (fan.name === 'tail' ? 0.5 : 1);
}

export function clothPoint(fan: Fan, panel: number, crease: number, share: number): Vec3 {
  const reach = clothReach(fan, panel, crease) * share;
  const { out, run, height } = creaseAt(fan, panel, crease);
  const open = inFrame(fan, fan.pivot[0] + out * reach, height * reach, fan.pivot[1] + run * reach);
  if (fan.rolled <= 0) return open;
  const across = (panel + crease / CREASES) / (fan.ribs.length - 1);
  const [least, most] = fan.rollRadius;
  return mix(open, rolledAt(fan, reach, across * HALF_TURN, least + (most - least) * (crease % 2 === 0 ? 0.2 : 1)), fan.rolled);
}

export interface Rod {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly thick: number;
}

const BOTH = [1, -1] as const;
const LIES: Vec3 = [0, 0, -1];

function swungFrom(from: Vec3, to: Vec3, share: number, about: Vec3): Vec3 {
  if (share <= 0) return from;
  if (share >= 1) return to;
  const [a, b] = [normalize(from), normalize(to)];
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * share;
  const hinge = cross(a, b);
  const axis = length(hinge) < 1e-6 ? about : normalize(hinge);
  const turnedAway = add(scale(a, Math.cos(angle)), scale(cross(axis, a), Math.sin(angle)));
  return scale(turnedAway, length(from) + (length(to) - length(from)) * share);
}

export function barRods(spread: number): readonly Rod[] {
  const { hangsFrom, at, thick } = GLIDER.bar;
  const [from, to] = OPENING_OF_WINGS.bar;
  const [drops, opens] = [within(spread, from, from + (to - from) * 0.75), within(spread, from + (to - from) * 0.45, to)];
  const hinge: Vec3 = [0, 0, hangsFrom];
  return BOTH.flatMap((side) => {
    const hung = sub([side * at[0], at[1], at[2]], hinge);
    const upright = swungFrom(scale(LIES, length(hung)), hung, drops, [1, 0, 0]);
    const elbow = add(hinge, upright);
    const half = swungFrom(scale(normalize(upright), -at[0]), [-side * at[0], 0, 0], opens, [0, 0, 1]);
    const isShut = 1 - clamp01(drops * 8);
    return [{ from: hinge, to: elbow, thick: thick * 0.8 * (1 - 0.35 * isShut) }, { from: elbow, to: add(elbow, half), thick: thick * (1 - 0.45 * isShut) }];
  });
}

export function restRods(spread: number): readonly Rod[] {
  const { hangsFrom, drops, halfWide, thick } = GLIDER.rest;
  const [from, to] = OPENING_OF_WINGS.rest;
  const [hangs, opens] = [within(spread, from, from + (to - from) * 0.75), within(spread, from + (to - from) * 0.45, to)];
  const hinge: Vec3 = [0, 0, hangsFrom];
  const hung = sub([drops[0], drops[1], drops[2]], hinge);
  const strut = swungFrom([0, 0, length(hung)], hung, hangs, [1, 0, 0]);
  const foot = add(hinge, strut);
  const isShut = 1 - clamp01(hangs * 8);
  const slim = thick * (1 - 0.3 * isShut);
  return [{ from: hinge, to: foot, thick: slim }, ...BOTH.map((side) => ({ from: foot, to: add(foot, swungFrom(scale(normalize(strut), -halfWide), [side * halfWide, 0, 0], opens, [0, 0, 1])), thick: slim }))];
}

export const FANS_A_SIDE = 3;
export const FAN_FLOATS = 8;

export function fanSectors(spread: number): readonly (readonly [out: number, run: number, towardOut: number, towardRun: number, sine: number, cosine: number, reach: number, grows: number])[] {
  const { inner, outer, tail } = wingAt(spread, 1);
  return [inner, outer, tail].map(({ pivot, ribs }) => {
    const [first, last] = [ribs[0]!, ribs[ribs.length - 1]!];
    const half = (last.angle - first.angle) / 2;
    const reach = mean(ribs.map(({ length }) => length));
    const middle = along(first.angle + half);
    return [pivot[0], pivot[1], middle[0], middle[1], Math.sin(half), Math.cos(half), reach, (last.length - first.length) / 2 / Math.max(0.1, Math.sin(half))] as const;
  });
}

function fanArea({ ribs, sector }: Fan): number {
  return ribs.slice(1).reduce((sum, rib, index) => sum + 0.5 * rib.length * ribs[index]!.length * Math.sin(sector), 0);
}

const OPEN_WING = wingAt(1, 1);
export const WING_AREA = 2 * (fanArea(OPEN_WING.inner) + fanArea(OPEN_WING.outer) + fanArea(OPEN_WING.tail));
export const WING_SPAN = 2 * Math.max(...OPEN_WING.outer.ribs.map((rib, index) => ribPoint(OPEN_WING.outer, index, rib.length)[0]));

export function barGrip(sign: number, spread: number): { readonly at: Vec3; readonly thumbward: Vec3; readonly radius: number } {
  const half = barRods(spread)[sign === 1 ? 1 : 3]!;
  return { at: mix(half.from, half.to, 1 - GLIDER.bar.grips / GLIDER.bar.at[0]), thumbward: normalize(sub(half.to, half.from)), radius: half.thick };
}
