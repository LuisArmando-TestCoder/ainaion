/** @central Every number of climbing, in metres, seconds and radians. `CLIMBING` is how the being climbs and tires, the same on any great being; `NATURES` is what each kind of great being is like to climb: how far its body reaches, how often it loses patience, how hard it shakes, and where on its back one is set down. */
import type { Temper } from '../../math/throe.ts';

export const CLIMBING = {
  wakesWithin: 45,
  reach: { arms: 1.15, chest: 1.2, wider: 0.6, lands: 0.5, catchesAfter: 0.6, takesAfter: 0.35, landsOn: 0.55 },
  speed: { wall: 0.8, wallFast: 1.35, back: 1.9, backFast: 3, quickens: 5, shaken: 0.25, spent: 0.6, turning: 0.25 },
  turns: { heading: 3.4, frame: 9, upright: 1.4, slip: 8 },
  uphill: 3,
  steepFrom: 0.45,
  leastJump: 0.35,
  stepsOffBelow: 0.95,
  upright: { from: 0.62, full: 0.9, shaken: 0.3, freesHands: 0.7, freesPerSecond: 3.2 },
  body: { hips: 0.865, legs: 0.985, off: 0.27, below: 0.1, sways: 0.025, lean: { wall: 4, running: 8 } },
  hands: { ahead: 0.58, aside: 0.23, bar: 0.022, over: 0.018, swings: 0.16 },
  feet: { behind: 0.64, comesUnder: 1.6, aside: 0.16, standsAside: 0.115, lift: 0.07 },
  steps: { half: { wall: 0.21, back: 0.6 }, seconds: [0.17, 0.38], idles: 0.13, reach: 0.9, farthest: 0.55, aimsUntil: 0.6 },
  grip: { hangs: 120, moving: 1.3, fast: 2, recovers: 8, restsBelow: 0.06, friction: 0.7, shaking: 5, shaken: 0.3, tires: 0.25, mostPush: 12, feels: 9, catches: 0.05, jolt: { from: 6, full: 26 } },
  leaves: { slips: 1.1, leaps: { out: 2.6, up: 3.7, ahead: 1.8 } },
  joins: { takes: 0.4, leaves: 0.45 },
} as const;

export interface Nature {
  readonly reach: number;
  readonly temper: Temper;
  readonly calm: readonly [least: number, most: number];
  readonly perch: { readonly across: number; readonly along: number };
}

export const NATURES = {
  giant: { reach: 0.8, temper: { lasts: 5, turns: 0.075, every: 1.9 }, calm: [16, 30], perch: { across: 0.05, along: 0 } },
  whale: { reach: 0.75, temper: { lasts: 7, turns: 0.3, every: 3.4 }, calm: [20, 38], perch: { across: 0, along: 0.38 } },
} as const satisfies Record<string, Nature>;
