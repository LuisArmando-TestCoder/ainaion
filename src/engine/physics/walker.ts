import { GAIT, phaseRate } from '../anim/gait.ts';
import { SWIM } from '../anim/swim.ts';
import { add, cross, dot, normalize, rotateAround, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { GroundKind } from '../world/ground-kind.ts';

export interface Ground {
  readonly under: (direction: Vec3) => { readonly radius: number };
  readonly sea?: number;
  readonly kindAt?: (direction: Vec3) => GroundKind;
}

export interface WalkerState {
  readonly position: Vec3;
  readonly forward: Vec3;
  readonly speed: number;
  readonly fallSpeed: number;
  readonly phase: number;
  readonly blocked: boolean;
  readonly grounded: boolean;
  readonly slope: number;
  readonly sideSlope: number;
  readonly pace: number;
  readonly slide: number;
  readonly slideSpent: boolean;
  readonly swim: number;
  readonly wading: number;
}

export interface WalkerIntent {
  readonly forward: number;
  readonly turn: number;
  readonly slide?: boolean;
}

export interface WalkerStep {
  readonly state: WalkerState;
}

export const WALK_SPEED = 1.25;
export const PACES = { stroll: 0.5, walk: 1, jog: 1.7, sprint: 3.3 } as const;
export type Pace = keyof typeof PACES;
export const STEP_UP = 0.55;
export const GRAVITY = 9.8;
const TURN_RATE = 1.6;
const ACCELERATION = 2.2;
const BRAKING = 5;
const SPRINT_ACCELERATION = 3.2;
const DASH_ACCELERATION = 14;
const DASH_PACE = (PACES.jog + PACES.sprint) / 2;
const DASH_BRAKING = 9;
const PACE_CHANGE = 0.4;
const WALL_FEELER = 0.02;
export const SLIDE = { entrySpeed: 2, slowest: 0.9, fastest: 9, friction: 1.6, settleSeconds: 0.22 } as const;
export const SLOPE_EFFORT = { climbing: 2.2, descending: 0.9 } as const;

export function paceOnSlope(grade: number): number {
  return 1 / (1 + (grade > 0 ? SLOPE_EFFORT.climbing : -SLOPE_EFFORT.descending) * grade);
}

function gradeAlong(position: Vec3, along: Vec3, ground: Ground): number {
  const radiusAt = (distance: number): number => ground.under(normalize(add(position, scale(along, distance)))).radius;
  const grade = (radiusAt(GAIT.slopeProbe) - radiusAt(-GAIT.slopeProbe)) / (2 * GAIT.slopeProbe);
  return Math.max(-1, Math.min(1, grade));
}

export function upOf(state: WalkerState): Vec3 {
  return normalize(state.position);
}

export function rightOf(state: WalkerState): Vec3 {
  return normalize(cross(state.forward, upOf(state)));
}

export function createWalker(direction: Vec3, heading: Vec3, ground: Ground): WalkerState {
  const up = normalize(direction);
  const hit = ground.under(up);
  return {
    position: scale(up, hit.radius),
    forward: normalize(tangentPart(heading, up)),
    speed: 0,
    fallSpeed: 0,
    phase: 0,
    blocked: false,
    grounded: true,
    slope: 0,
    sideSlope: 0,
    pace: 1,
    slide: 0,
    slideSpent: false,
    swim: 0,
    wading: 0,
  };
}

function approach(current: number, target: number, maxDelta: number): number {
  return current + Math.max(-maxDelta, Math.min(maxDelta, target - current));
}

function fraction(value: number): number {
  return value - Math.floor(value);
}

export const WADING_DRAG = 0.5;

export function swimming(state: WalkerState): boolean {
  return state.swim > 0.5;
}

function footingIn(ground: Ground, sea: number): Ground {
  return { under: (direction) => ({ radius: Math.max(ground.under(direction).radius, sea - SWIM.depth) }) };
}

function strokeRate(speed: number): number {
  return SWIM.strokesPerSecond * (SWIM.treadingShare + (1 - SWIM.treadingShare) * Math.min(1, Math.abs(speed) / SWIM.speed));
}

export function sliding(state: WalkerState): boolean {
  return state.slide > 0.5;
}

function keepsSliding(state: WalkerState, intent: WalkerIntent): boolean {
  if (intent.slide !== true || state.slideSpent || state.blocked || state.wading > 0) return false;
  return state.speed > (state.slide > 0 ? SLIDE.slowest : SLIDE.entrySpeed);
}

function slidSpeed(state: WalkerState, seconds: number): number {
  const downhill = -state.slope / Math.hypot(1, state.slope);
  return Math.min(SLIDE.fastest, Math.max(0, state.speed + (GRAVITY * downhill - SLIDE.friction) * seconds));
}

function brakingFrom(speed: number): number {
  return speed > WALK_SPEED * DASH_PACE ? DASH_BRAKING : BRAKING;
}

function quickeningToward(targetSpeed: number): number {
  if (targetSpeed > WALK_SPEED * DASH_PACE) return DASH_ACCELERATION;
  return targetSpeed > WALK_SPEED ? SPRINT_ACCELERATION : ACCELERATION;
}

export function stepWalker(state: WalkerState, intent: WalkerIntent, seconds: number, land: Ground, sea = -Infinity): WalkerStep {
  const ground = footingIn(land, sea);
  const up = upOf(state);
  const radius = Math.hypot(...state.position);
  const forward = normalize(tangentPart(rotateAround(state.forward, up, -intent.turn * TURN_RATE * seconds), up));
  const pace = approach(state.pace, paceOnSlope(state.slope * Math.sign(intent.forward)), PACE_CHANGE * seconds);
  const strolling = WALK_SPEED * intent.forward * pace * (1 - WADING_DRAG * state.wading) * (state.blocked ? 0 : 1);
  const targetSpeed = swimming(state) ? Math.max(-SWIM.speed, Math.min(SWIM.speed, strolling)) : strolling;
  const slowing = Math.abs(targetSpeed) < Math.abs(state.speed);
  const quickening = quickeningToward(Math.abs(targetSpeed));
  const gliding = keepsSliding(state, intent);
  let speed = gliding ? slidSpeed(state, seconds) : approach(state.speed, targetSpeed, (slowing ? brakingFrom(Math.abs(state.speed)) : quickening) * seconds);
  const moved = normalize(add(state.position, scale(forward, speed * seconds)));
  const ahead = ground.under(moved);
  const heading = Math.sign(speed || intent.forward);
  const feeler = normalize(add(state.position, scale(forward, heading * Math.max(Math.abs(speed) * seconds, WALL_FEELER))));
  const blocked = heading !== 0 && ground.under(feeler).radius > radius + STEP_UP;
  const direction = blocked ? up : moved;
  const here = blocked ? ground.under(up) : ahead;
  if (blocked) speed = 0;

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
  const position = scale(newUp, height);
  const facing = normalize(tangentPart(forward, newUp));
  const slope = gradeAlong(position, facing, ground);
  const depth = sea - land.under(newUp).radius;
  const next: WalkerState = {
    position,
    forward: facing,
    speed,
    fallSpeed,
    phase: gliding ? state.phase : fraction(state.phase + (swimming(state) ? strokeRate(speed) : phaseRate(speed, slope) * Math.sign(speed || 1)) * seconds),
    blocked,
    grounded,
    slope,
    sideSlope: gradeAlong(position, normalize(cross(facing, newUp)), ground),
    pace,
    slide: approach(state.slide, gliding ? 1 : 0, seconds / SLIDE.settleSeconds),
    swim: approach(state.swim, depth >= SWIM.depth ? 1 : 0, seconds / SWIM.settleSeconds),
    wading: Math.max(0, Math.min(1, depth / SWIM.depth)),
    slideSpent: intent.slide === true && (state.slideSpent || (state.slide > 0 && !gliding)),
  };
  return { state: next };
}

export function headingToward(state: WalkerState, target: Vec3): number {
  const up = upOf(state);
  const flat = tangentPart(target, up);
  const right = rightOf(state);
  return Math.atan2(dot(flat, right), dot(flat, state.forward));
}
