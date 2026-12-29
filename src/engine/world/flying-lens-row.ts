/** @central The one row of numbers that tells the card where the flying lens hangs, which way it looks and how fast it goes. FLYING_LENS_BODY is what the thing itself measures: a glass, the brass ring that holds it, and the light ring that turns about it. */
import type { Vec3 } from '../math/vec3.ts';

export const FLYING_LENS_BODY = { reach: 0.27, glass: { curve: 0.21, apart: 0.14 }, ring: { radius: 0.165, thick: 0.017 }, light: { radius: 0.225, thick: 0.0065, turnsPerSecond: 0.22 } } as const;

export const flyingLensRow = (at: Vec3, looks: Vec3, speed: number): Float32Array<ArrayBuffer> => new Float32Array([...at, FLYING_LENS_BODY.reach, ...looks, speed]);
export const FLYING_LENS_ROW_FLOATS = 8;
