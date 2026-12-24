/** @central How a giant walks, as a pure function of how far it has walked. Each foot stands on one spot while the body passes over it, then swings to the next, in the order hind left, fore left, hind right, fore right. Because a standing foot is looked up and never moved, it cannot slide, and any moment of the walk can be asked for in any order. */
import { rotateByQuaternion, type Quaternion } from '../../math/dual-quaternion.ts';
import { blendedTurn, joined, turnAbout, turnBetween, turnToBasis } from '../../math/quaternion.ts';
import { add, dot, mix, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { Terrain } from '../pathfinding.ts';
import { GIANT, giantSpeed, type LegName, strideMetres } from './plan.ts';
import type { Route, RouteFrame } from './route.ts';

export interface FootRest {
  readonly toe: Vec3;
  readonly ankle: Vec3;
}

export interface Foot {
  readonly toe: Vec3;
  readonly ankle: Vec3;
  readonly turn: Quaternion;
  readonly step: number;
  readonly isDown: boolean;
  readonly liftedFor: number;
  readonly groundRadius: number;
}

interface Hold {
  readonly up: Vec3;
  readonly forward: Vec3;
  readonly print: GiantPrintResponse;
  readonly turn: Quaternion;
  readonly groundRadius: number;
}

export interface GiantPrintResponse {
  readonly depth: number;
  readonly rim: number;
}

export interface Footfall {
  readonly at: Vec3;
  readonly forward: Vec3;
  readonly print: GiantPrintResponse;
  readonly pressed: number;
  readonly liftedFor: number;
}

export interface GiantTerrain extends Terrain {
  readonly printAt?: (up: Vec3) => GiantPrintResponse;
}

export interface Steps {
  readonly footfall: (leg: LegName, step: number, travelled: number) => Footfall;
  readonly foot: (leg: LegName, travelled: number) => Foot;
  readonly landingAt: (leg: LegName, step: number) => number;
}

const FULL_TURN = 2 * Math.PI;
const ACROSS: Vec3 = [0, 0, 1];
const SOLE_PROBE = 0.035;
const SOLE_TILTS = 0.7;
const NO_PRINT: GiantPrintResponse = { depth: 0, rim: 0 };
const MOST_HOLDS = 1024;

export const settled = (t: number): number => t * t * t * (t * (6 * t - 15) + 10);
const between = (value: number, from: number, to: number): number => settled(Math.max(0, Math.min(1, (value - from) / (to - from))));

export const frameTurn = ({ ahead, up, right }: RouteFrame): Quaternion => turnToBasis(ahead, up, right);

export const wave = (share: number, turns = 1): number => Math.cos(FULL_TURN * turns * share);

export function cycleOf(leg: LegName, travelled: number): { readonly step: number; readonly share: number } {
  const place = travelled / strideMetres - GIANT.phases[leg];
  return { step: Math.floor(place), share: place - Math.floor(place) };
}

export const pressedAfter = (share: number): number => settled(Math.max(0, Math.min(1, share / GIANT.sinksIn)));

export function footPitch(share: number): number {
  const { onGround, heelRises, heelRisesFrom, landsToesUp } = GIANT;
  if (share < onGround) return -heelRises * 0.5 * between(share / onGround, heelRisesFrom, 1);
  const swing = (share - onGround) / (1 - onGround);
  const trailing = -heelRises * (0.5 + 0.5 * between(swing, 0, 0.3)) * (1 - between(swing, 0.3, 0.8));
  return trailing + landsToesUp * between(swing, 0.45, 0.8) * (1 - between(swing, 0.8, 1));
}

export function createSteps(route: Route, terrain: GiantTerrain, rests: Readonly<Record<LegName, FootRest>>): Steps {
  const holds = new Map<string, Hold>();
  const bumps = new Map<string, number>();
  const kept = <Value>(store: Map<string, Value>, key: string, make: () => Value): Value => {
    const known = store.get(key);
    if (known !== undefined) return known;
    const made = make();
    if (store.size >= MOST_HOLDS) store.delete(store.keys().next().value!);
    store.set(key, made);
    return made;
  };
  const landingAt = (leg: LegName, step: number): number => (step + GIANT.phases[leg]) * strideMetres;
  const groundAt = (point: Vec3): number => terrain.under(normalize(point)).radius;
  const tiltAt = (toe: Vec3, frame: RouteFrame): Quaternion => {
    const reach = SOLE_PROBE * GIANT.height;
    const rise = (direction: Vec3): number => (groundAt(add(toe, scale(direction, reach))) - groundAt(add(toe, scale(direction, -reach)))) / (2 * reach);
    const normal = sub(sub(frame.up, scale(frame.ahead, rise(frame.ahead) * SOLE_TILTS)), scale(frame.right, rise(frame.right) * SOLE_TILTS));
    return turnBetween(frame.up, normal);
  };
  const holdOf = (leg: LegName, step: number): Hold => kept(holds, `${leg} ${step}`, () => {
    const frame = route.at(landingAt(leg, step) + (GIANT.onGround / 2) * strideMetres);
    const rest = rests[leg].toe;
    const beside = add(scale(frame.up, terrain.waterRadius), add(scale(frame.ahead, rest[0] * GIANT.height), scale(frame.right, rest[2] * GIANT.height)));
    const up = normalize(beside);
    const groundRadius = groundAt(beside);
    const forward = normalize(sub(frame.ahead, scale(up, dot(frame.ahead, up))));
    return { up, forward, print: terrain.printAt?.(up) ?? NO_PRINT, turn: joined(tiltAt(scale(up, groundRadius), { ...frame, up }), frameTurn(frame)), groundRadius };
  });
  const bumpOver = (leg: LegName, step: number, from: Hold, to: Hold): number => kept(bumps, `${leg} ${step}`, () => {
    const middle = mix(from.up, to.up, 0.5);
    return Math.max(0, groundAt(middle) - (from.groundRadius + to.groundRadius) / 2) * 1.2;
  });
  const toeOver = (leg: LegName, up: Vec3, ground: number): Vec3 => scale(up, ground + GIANT.standsBelowToe[leg] * GIANT.height);
  return {
    landingAt,
    footfall: (leg, step, travelled) => {
      const { up, forward, print, groundRadius } = holdOf(leg, step);
      const since = travelled - landingAt(leg, step);
      return { at: scale(up, groundRadius), forward, print, pressed: pressedAfter(since / strideMetres), liftedFor: Math.max(0, since - GIANT.onGround * strideMetres) / giantSpeed };
    },
    foot: (leg, travelled) => {
      const { step, share } = cycleOf(leg, travelled);
      const from = holdOf(leg, step);
      const pitched = (turn: Quaternion): Quaternion => joined(turn, turnAbout(ACROSS, footPitch(share)));
      const ankleFrom = (toe: Vec3, turn: Quaternion): Vec3 => add(toe, scale(rotateByQuaternion(turn, sub(rests[leg].ankle, rests[leg].toe)), GIANT.height));
      if (share < GIANT.onGround) {
        const turn = pitched(from.turn);
        const toe = toeOver(leg, from.up, from.groundRadius - from.print.depth * pressedAfter(share));
        return { toe, ankle: ankleFrom(toe, turn), turn, step, isDown: true, liftedFor: 0, groundRadius: from.groundRadius - from.print.depth };
      }
      const to = holdOf(leg, step + 1);
      const swing = (share - GIANT.onGround) / (1 - GIANT.onGround);
      const across = settled(swing);
      const lifted = (GIANT.lift * GIANT.height + bumpOver(leg, step, from, to)) * 64 * (swing * (1 - swing)) ** 3;
      const sunk = from.groundRadius - from.print.depth;
      const groundRadius = sunk + (to.groundRadius - to.print.depth - sunk) * across;
      const toe = toeOver(leg, normalize(mix(from.up, to.up, across)), sunk + (to.groundRadius - sunk) * across + lifted);
      const turn = pitched(blendedTurn([from.turn, to.turn], [1 - across, across]));
      return { toe, ankle: ankleFrom(toe, turn), turn, step, isDown: false, liftedFor: ((share - GIANT.onGround) * strideMetres) / giantSpeed, groundRadius };
    },
  };
}

export function heading(from: RouteFrame, to: RouteFrame): number {
  return Math.atan2(dot(to.ahead, from.right), dot(to.ahead, from.ahead));
}
