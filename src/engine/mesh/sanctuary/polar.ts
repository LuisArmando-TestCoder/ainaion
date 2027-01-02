/** @central Small helpers for building around a centre: points and directions from an angle, a radius and a height, and picks from a list by a roll of the dice. */
import type { Vec3 } from '../../math/vec3.ts';
import type { Dice } from '../../world/sanctuary-plan.ts';

export const at = (radius: number, angle: number, height: number): Vec3 => [radius * Math.cos(angle), height, radius * Math.sin(angle)];
export const outward = (angle: number): Vec3 => [Math.cos(angle), 0, Math.sin(angle)];
export const inward = (angle: number): Vec3 => [-Math.cos(angle), 0, -Math.sin(angle)];
export const onward = (angle: number): Vec3 => [-Math.sin(angle), 0, Math.cos(angle)];
export const backward = (angle: number): Vec3 => [Math.sin(angle), 0, -Math.cos(angle)];
export type Range = readonly [low: number, high: number];
export const inRange = ([low, high]: Range, dice: Dice): number => low + (high - low) * dice();
export const UP: Vec3 = [0, 1, 0];
export const DOWN: Vec3 = [0, -1, 0];

export const pick = <T>(list: readonly T[], roll: number): T => list[Math.min(list.length - 1, Math.floor(roll * list.length))]!;
export const spread = (dice: Dice, reach: number): number => (dice() * 2 - 1) * reach;
export const mixed = (a: Vec3, b: Vec3, share: number): Vec3 => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];
export const plus = (a: Vec3, b: Vec3, by = 1): Vec3 => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by];
