import { footOffset, phaseRate, strideLength } from '../anim/gait.ts';

export type Ground = (x: number, z: number) => number;

export interface WalkerState {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly heading: number;
  readonly speed: number;
  readonly phase: number;
  readonly sink: number;
}

export interface WalkerIntent {
  readonly forward: number;
  readonly turn: number;
}

export interface FootPlant {
  readonly x: number;
  readonly z: number;
  readonly angle: number;
}

export interface WalkerStep {
  readonly state: WalkerState;
  readonly plants: readonly FootPlant[];
}

export const WALK_SPEED = 1.25;
export const REPOSE_SLOPE = Math.tan((33 * Math.PI) / 180);
const TURN_RATE = 1.6;
const ACCELERATION = 2.2;
const SLIDE_SPEED = 1.4;
const SINK_BASE = 0.035;
const SINK_PER_SLOPE = 0.05;
const PROBE = 0.5;
const HIP_HALF_WIDTH = 0.11;
const LEG_PHASES = [0, 0.5] as const;

export function createWalker(x: number, z: number, heading: number, ground: Ground): WalkerState {
  return { x, z, y: ground(x, z) - SINK_BASE, heading, speed: 0, phase: 0, sink: SINK_BASE };
}

function gradient(ground: Ground, x: number, z: number): readonly [number, number] {
  return [
    (ground(x + PROBE, z) - ground(x - PROBE, z)) / (2 * PROBE),
    (ground(x, z + PROBE) - ground(x, z - PROBE)) / (2 * PROBE),
  ];
}

function approach(current: number, target: number, maxDelta: number): number {
  return current + Math.max(-maxDelta, Math.min(maxDelta, target - current));
}

function fraction(value: number): number {
  return value - Math.floor(value);
}

function plantsBetween(before: WalkerState, after: WalkerState): FootPlant[] {
  const plants: FootPlant[] = [];
  const stride = strideLength(after.speed);
  const sinH = Math.sin(after.heading);
  const cosH = Math.cos(after.heading);
  LEG_PHASES.forEach((offset, index) => {
    const wrapped = fraction(after.phase + offset) < fraction(before.phase + offset);
    if (!wrapped || after.speed < 0.1) return;
    const side = index === 0 ? -1 : 1;
    const forward = footOffset(after.phase + offset, stride).forward + 0.08;
    const right = side * HIP_HALF_WIDTH;
    plants.push({
      x: after.x + sinH * forward + cosH * right,
      z: after.z + cosH * forward - sinH * right,
      angle: after.heading,
    });
  });
  return plants;
}

export function stepWalker(state: WalkerState, intent: WalkerIntent, seconds: number, ground: Ground): WalkerStep {
  const heading = state.heading + intent.turn * TURN_RATE * seconds;
  const dirX = Math.sin(heading);
  const dirZ = Math.cos(heading);
  const [gx, gz] = gradient(ground, state.x, state.z);
  const steepness = Math.hypot(gx, gz);
  const grade = (gx * dirX + gz * dirZ) * Math.sign(intent.forward || 1);
  const effort = Math.max(0.25, Math.min(1, 1 - Math.max(grade, 0) * 1.1)) * (1 + 0.25 * Math.max(-grade, 0));
  const targetSpeed = WALK_SPEED * intent.forward * effort;
  const speed = approach(state.speed, targetSpeed, ACCELERATION * seconds);
  const sliding = steepness > REPOSE_SLOPE ? (SLIDE_SPEED * (steepness - REPOSE_SLOPE)) / steepness : 0;
  const x = state.x + dirX * speed * seconds - gx * sliding * seconds;
  const z = state.z + dirZ * speed * seconds - gz * sliding * seconds;
  const sink = approach(state.sink, SINK_BASE + SINK_PER_SLOPE * Math.min(steepness, 1), 0.2 * seconds);
  const next: WalkerState = {
    x,
    z,
    y: ground(x, z) - sink,
    heading,
    speed,
    phase: fraction(state.phase + phaseRate(speed) * seconds * Math.sign(speed || 1)),
    sink,
  };
  return { state: next, plants: plantsBetween(state, next) };
}
