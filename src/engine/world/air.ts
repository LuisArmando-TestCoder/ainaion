/** @central How thick the air is, for whatever falls or flies through it. Air rests on the air beneath it, so it thins by the work it costs to lift it there against the one pull of gravity, and a world whose pull fades quickly keeps its air far up. AIR holds the two numbers this takes: how heavy air is at the sea, and how much warmth a kilogram of it carries. */
import { liftingWork, type Mass } from '../gravity/pull.ts';

export const AIR = { atTheSea: 1.225, warmth: 82_700 } as const;

export const airDensityAt = (mass: Mass, sea: number, distance: number): number => AIR.atTheSea * Math.exp(-Math.max(0, liftingWork(mass, sea, distance)) / AIR.warmth);

export const pressOf = (density: number, speed: number): number => 0.5 * density * speed ** 2;
