/** @central How waves meet a beach. In shallow water a wave runs at the root of gravity times depth, so it slows down as it comes in, its crests crowd together and it grows (Green's law) until it is `breaksAt` of the depth and breaks. What is left of it is thrown up the sand and comes back under its own weight alone, a parabola in time. Nothing is simulated: every moment follows from the metres to the still waterline and the clock, so a pixel far out costs nothing more than one near by. The painter is gpu/shaders/surf.wgsl.ts. */
import { GRAVITY } from '../gravity/pull.ts';
export const SURF = { gravity: GRAVITY, slope: 0.075, seconds: 7.5, offshore: { height: 0.34, deep: 1.6 }, breaksAt: 0.78, throws: 2.1, uneven: 0.35, wobble: 1.6, trails: { white: 1.1, lace: 4.5 }, dries: 5, meets: 3, stirs: { deep: 1.7, churns: 1.5, tongues: [0, 0.9, 2.1, 3.6], wanders: 0.9, edge: 0.07, trails: 0.45, rests: 5 } } as const;

export const secondsToShore = (metresOut: number, slope: number): number => 2 * Math.sqrt(Math.max(metresOut, 0) / (SURF.gravity * slope));

export const swellHeight = (deep: number): number => Math.min(SURF.offshore.height * (SURF.offshore.deep / Math.max(deep, 1e-3)) ** 0.25, SURF.breaksAt * deep);

export const swashAt = (since: number, thrown: number, slope: number): number => Math.max(0, thrown * since - 0.5 * SURF.gravity * slope * since * since);

export const swashReach = (thrown: number, slope: number): number => thrown ** 2 / (2 * SURF.gravity * slope);
