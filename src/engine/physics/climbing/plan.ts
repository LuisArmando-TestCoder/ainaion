/** @central Every number of climbing, in metres, seconds and radians. `CLIMBING` is how the being climbs and tires, the same on any great being; `NATURES` is what each kind of great being is like to climb: how far its body reaches, how often it loses patience, how hard it shakes, how much of the weight its surface lets the feet carry, and where on its back one is set down. Standing stone is one of them. `statics` are the lever arms of a body on a wall: how far its weight hangs off the wall, how far the hands are above the feet, and where between them the weight lies. `grip.strength` is what two hands can hold in body weights and `critical` the share of it they can hold for ever, both as measured on climbers. */
import type { Temper } from '../../math/throe.ts';

export const CLIMBING = {
  wakesWithin: 45,
  reach: { arms: 1.15, touches: 0.65, shoulders: 1.5, wider: 0.6, lands: 0.5, catchesAfter: 0.6, landsOn: 0.55 },
  speed: { wall: 0.8, wallFast: 1.35, back: 1.9, backFast: 3, quickens: 5, shaken: 0.25, spent: 0.6, turning: 0.25, roof: 0.6 },
  turns: { normal: 7, heading: 3.4, frame: 9, upright: 1.4, slip: 8 },
  uphill: 3,
  steepFrom: 0.45,
  stepsOffBelow: 0.95,
  upright: { from: 0.62, full: 0.9, shaken: 0.3, freesHands: 0.7, freesPerSecond: 3.2 },
  body: { hips: 0.865, legs: 0.985, off: 0.27, below: { moving: 0.14, resting: 0.3, least: -0.25 }, crouches: 0.4, settles: 2.2, turns: 0.3, sways: 0.025, lean: { wall: 4, running: 8 } },
  hands: { ahead: 0.58, aside: 0.23, bar: 0.022, over: 0.018, swings: 0.16 },
  feet: { behind: 0.64, comesUnder: 1.6, aside: 0.16, standsAside: 0.115, lift: 0.07 },
  steps: { half: { wall: 0.21, back: 0.6 }, seconds: [0.17, 0.38], idles: 0.13, reach: 0.9, aimsUntil: 0.6, corrects: 0.08, follows: 0.45 },
  hanging: { from: -0.35, aligned: 0.8, hooks: [0.35, 0.8], leads: [-0.1, 0.25] },
  statics: { off: 0.33, tall: 1.22, high: 0.53, friction: 0.7, mostPush: 12 },
  grip: { strength: 1.55, critical: 0.2, spends: 0.04, moving: 1.5, fast: 2.2, recovers: 8, shaken: 0.045, tires: 0.25, feels: 9, catches: 0.05, jolt: { from: 6, full: 26 } },
  shakesOut: { after: 1.6, every: 3, below: 0.97, restores: 1.6, swings: 0.05, perSecond: 3.2 },
  clears: { heights: [0, 0.35, 0.7, 0.9], by: 0.07, most: 6, perSecond: 7 },
  ground: { stands: 0.75, upright: 0.5 },
  leaves: { slips: 1.1, leaps: { out: 2.6, up: 3.7, ahead: 1.8 } },
  joins: { takes: 0.4, leaves: 0.45 },
} as const;

export interface Nature {
  readonly reach: number;
  readonly temper: Temper | null;
  readonly calm: readonly [least: number, most: number];
  readonly footing: number;
  readonly isGround: boolean;
  readonly perch: { readonly across: number; readonly along: number };
}

export const NATURES = {
  giant: { reach: 0.8, temper: { lasts: 5, turns: 0.075, every: 1.9 }, calm: [16, 30], footing: 0.5, isGround: false, perch: { across: 0.05, along: 0 } },
  whale: { reach: 0.75, temper: { lasts: 7, turns: 0.3, every: 3.4 }, calm: [20, 38], footing: 0.5, isGround: false, perch: { across: 0, along: 0.38 } },
  stone: { reach: 0, temper: null, calm: [0, 0], footing: 0.9, isGround: true, perch: { across: 0, along: 0 } },
} as const satisfies Record<string, Nature>;
