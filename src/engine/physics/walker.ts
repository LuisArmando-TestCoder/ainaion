import { footOffset, phaseRate, strideLength } from '../anim/gait.ts';
import { add, cross, dot, normalize, rotateAround, scale, tangentPart, type Vec3 } from '../math/vec3.ts';

export interface Ground {
  readonly under: (direction: Vec3, radius: number, stepUp: number, hint: number) => { readonly cell: number; readonly radius: number };
}

export interface WalkerState {
  readonly position: Vec3;
  readonly forward: Vec3;
  readonly speed: number;
  readonly fallSpeed: number;
  readonly phase: number;
  readonly cell: number;
  readonly blocked: boolean;
  readonly grounded: boolean;
}

export interface WalkerIntent {
  readonly forward: number;
  readonly turn: number;
}

export interface FootPlant {
  readonly position: Vec3;
  readonly forward: Vec3;
}

export interface WalkerStep {
  readonly state: WalkerState;
  readonly plants: readonly FootPlant[];
}

export const WALK_SPEED = 1.25;
export const STEP_UP = 0.55;
export const GRAVITY = 9.8;
const TURN_RATE = 1.6;
const ACCELERATION = 2.2;
const STEP_SLOWDOWN = 0.55;
const HIP_HALF_WIDTH = 0.11;
const LEG_PHASES = [0, 0.5] as const;

export function upOf(state: WalkerState): Vec3 {
  return normalize(state.position);
}

export function rightOf(state: WalkerState): Vec3 {
  return normalize(cross(state.forward, upOf(state)));
}

export function createWalker(direction: Vec3, heading: Vec3, ground: Ground): WalkerState {
  const up = normalize(direction);
  const hit = ground.under(up, 1e9, 0, 0);
  return {
    position: scale(up, hit.radius),
    forward: normalize(tangentPart(heading, up)),
    speed: 0,
    fallSpeed: 0,
    phase: 0,
    cell: hit.cell,
    blocked: false,
    grounded: true,
  };
}

function approach(current: number, target: number, maxDelta: number): number {
  return current + Math.max(-maxDelta, Math.min(maxDelta, target - current));
}

function fraction(value: number): number {
  return value - Math.floor(value);
}

function plantsBetween(before: WalkerState, after: WalkerState): FootPlant[] {
  if (Math.abs(after.speed) < 0.1 || !after.grounded) return [];
  const stride = strideLength(after.speed);
  const right = rightOf(after);
  const plants: FootPlant[] = [];
  LEG_PHASES.forEach((offset, index) => {
    if (fraction(after.phase + offset) >= fraction(before.phase + offset)) return;
    const forward = footOffset(after.phase + offset, stride).forward + 0.08;
    const side = (index === 0 ? -1 : 1) * HIP_HALF_WIDTH;
    plants.push({ position: add(add(after.position, scale(after.forward, forward)), scale(right, side)), forward: after.forward });
  });
  return plants;
}

export function stepWalker(state: WalkerState, intent: WalkerIntent, seconds: number, ground: Ground): WalkerStep {
  const up = upOf(state);
  const radius = Math.hypot(...state.position);
  const forward = normalize(tangentPart(rotateAround(state.forward, up, -intent.turn * TURN_RATE * seconds), up));
  const targetSpeed = WALK_SPEED * intent.forward * (state.blocked ? 0 : 1);
  let speed = approach(state.speed, targetSpeed, ACCELERATION * seconds);
  const moved = normalize(add(state.position, scale(forward, speed * seconds)));
  const ahead = ground.under(moved, radius, STEP_UP, state.cell);
  const blocked = ahead.radius > radius + STEP_UP;
  const direction = blocked ? up : moved;
  const here = blocked ? ground.under(up, radius, STEP_UP, state.cell) : ahead;
  if (blocked) speed = 0;
  else if (here.radius > radius + 1e-6) speed *= STEP_SLOWDOWN ** (seconds * 60 * 0.15);

  let fallSpeed = state.fallSpeed;
  let height = radius;
  if (here.radius >= radius) {
    height = here.radius;
    fallSpeed = 0;
  } else {
    fallSpeed += GRAVITY * seconds;
    height = Math.max(here.radius, radius - fallSpeed * seconds);
    if (height === here.radius) fallSpeed = 0;
  }
  const grounded = height === here.radius;
  const newUp = direction;
  const next: WalkerState = {
    position: scale(newUp, height),
    forward: normalize(tangentPart(forward, newUp)),
    speed,
    fallSpeed,
    phase: fraction(state.phase + phaseRate(speed) * seconds * Math.sign(speed || 1)),
    cell: here.cell,
    blocked,
    grounded,
  };
  return { state: next, plants: plantsBetween(state, next) };
}

export function headingToward(state: WalkerState, target: Vec3): number {
  const up = upOf(state);
  const flat = tangentPart(target, up);
  const right = rightOf(state);
  return Math.atan2(dot(flat, right), dot(flat, state.forward));
}
