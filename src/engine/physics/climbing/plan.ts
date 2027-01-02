/** @central Every number of climbing, in metres, seconds and radians. `CLIMBING` is how the being climbs and tires, the same on any great being; `NATURES` is what each kind of great being is like to climb: how far its body reaches, how it answers whoever climbs it, how much of the weight its surface lets the feet carry, and where on its back one is set down. Standing stone is one of them. `moods` say, for every zone of a body, how long it stays calm, how it shakes, whether it lifts the limb that is climbed and whether it turns its head to look. `statics` are the lever arms of a body on a wall: how far its weight hangs off the wall, how far the hands are above the feet, and where between them the weight lies. `loose` is how the body comes off its feet and back: what throws it off, when it hangs from its hands alone as a body of weight, and `control`, the share of its muscles it keeps once it is loose enough, a fifth more than a wreck has. `grabs` is the trick of catching hold in the middle of a crash: for how long one press of jump reaches out, and how long it then takes until the next one does. `grip.strength` is what two hands can hold in body weights and `critical` the share of it they can hold for ever, both as measured on climbers. */
import type { Temper } from '../../math/throe.ts';

export const CLIMBING = {
  wakesWithin: 45,
  reach: { arms: 1.15, touches: 0.65, shoulders: 1.5, wider: 0.6, lands: 0.5, catchesAfter: 0.6, landsOn: 0.55 },
  speed: { wall: 0.8, wallFast: 1.35, back: 1.9, backFast: 3, quickens: 5, shaken: 0.25, spent: 0.6, turning: 0.25, roof: 0.6 },
  turns: { normal: 7, heading: 3.4, frame: 9, upright: 1.4, slip: 8, detours: [0, 0.6, -0.6, 1.2, -1.2] },
  uphill: 3,
  steepFrom: 0.45,
  stepsOffBelow: 0.95,
  upright: { from: 0.62, full: 0.9, shaken: 0.3, freesHands: 0.7, freesPerSecond: 3.2 },
  body: { hips: 0.865, legs: 0.985, off: 0.27, below: { moving: 0.14, resting: 0.3, least: -0.25 }, crouches: 0.4, settles: 2.2, drawsIn: { rate: 12, damping: 1 }, turns: 0.3, sways: 0.025, lean: { wall: 4, running: 8 } },
  hands: { ahead: 0.58, aside: 0.23, bar: 0.022, over: 0.018, swings: 0.16 },
  feet: { behind: 0.64, comesUnder: 1.6, aside: 0.16, standsAside: 0.115, lift: 0.07 },
  steps: { half: { wall: 0.21, back: 0.6 }, seconds: [0.17, 0.38], idles: 0.13, reach: 0.9, aimsUntil: 0.6, corrects: 0.08, follows: 0.45 },
  hanging: { from: -0.35, aligned: 0.8, hooks: [0.35, 0.8], leads: [-0.1, 0.25] },
  statics: { off: 0.33, tall: 1.22, high: 0.53, friction: 0.7, mostPush: 12 },
  grip: { strength: 1.55, critical: 0.2, spends: 0.04, moving: 1.5, fast: 2.2, recovers: 8, shaken: 0.045, braced: 0.45, tires: 0.25, feels: 9, catches: 0.05, coat: { bare: 1.7, thick: 0.55 }, jolt: { from: 6, full: 26 } },
  shakesOut: { after: 1.6, every: 5, below: 0.97, restores: 1.6 },
  loose: {
    mostPush: 15, throwsOff: [0.35, 1.15], braced: 0.5, letsGo: 5, takesUp: 1.6, calms: [0.4, 2], leastTakesUp: 0.12,
    hangs: { from: 0.16, until: 0.1 }, control: { least: 0.2, from: 0.5 }, leapsBelow: 0.8, goesLimpFrom: 0.5,
    catches: { from: 1.5, full: 8, loosest: 0.85 }, pullsIn: { least: 0.35, perMetre: 0.5, bowsOut: 0.45 },
  },
  grabs: { lasts: 0.5, rests: 0.5 },
  leaps: {
    gathersIn: 0.75, nearest: 1.3, farthest: 4.6, underRoof: 0.55, leastAim: 0.2, tries: [1, 0.8, 0.6, 0.45], lands: 0.9, worthwhile: 0.6, strides: 0.7, facesAlike: 0.25,
    arc: { least: 0.12, perMetre: 0.09 }, lasts: { least: 0.3, perMetre: 0.095 }, slowsBy: 1.7, costs: [0.03, 0.12], landsWith: 0.55,
    sinks: 0.2, coils: 0.14, onBack: 0.5,
  },
  clears: { heights: [0, 0.35, 0.7, 0.9], by: 0.07, most: 6, perSecond: 7 },
  ground: { stands: 0.75, upright: 0.5, within: 0.6 },
  leaves: { slips: 1.1, leaps: { out: 2.6, up: 3.7, ahead: 1.8, least: 0.65 } },
  joins: { takes: 0.4, leaves: 0.45 },
} as const;

export type Zone = 'back' | 'limb' | 'head' | 'tail';

export interface Mood {
  readonly temper: Temper;
  readonly calm: readonly [least: number, most: number];
  readonly lifts: boolean;
  readonly watches: boolean;
}

export interface Nature {
  readonly reach: number;
  readonly moods: Readonly<Record<Zone, Mood>> | null;
  readonly footing: number;
  readonly isGround: boolean;
  readonly perch: { readonly across: number; readonly along: number };
}

export const NATURES = {
  giant: {
    reach: 0.8,
    moods: {
      back: { temper: { tenses: 1.6, lasts: 5, turns: 0.075, every: 1.9, head: 1.6 }, calm: [16, 30], lifts: false, watches: true },
      limb: { temper: { tenses: 1.3, lasts: 6.2, turns: 0.02, every: 1.6, head: 2 }, calm: [9, 15], lifts: true, watches: true },
      head: { temper: { tenses: 1.1, lasts: 4, turns: 0.03, every: 1.7, head: 5 }, calm: [10, 18], lifts: false, watches: false },
      tail: { temper: { tenses: 1.2, lasts: 4, turns: 0.06, every: 1.5, head: 1.6 }, calm: [13, 24], lifts: false, watches: true },
    },
    footing: 0.5, isGround: false, perch: { across: 0.05, along: 0 },
  },
  whale: {
    reach: 0.75,
    moods: {
      back: { temper: { tenses: 2, lasts: 7, turns: 0.3, every: 3.4, head: 1 }, calm: [20, 38], lifts: false, watches: false },
      limb: { temper: { tenses: 1.6, lasts: 5, turns: 0.22, every: 2.9, head: 1 }, calm: [14, 26], lifts: false, watches: false },
      head: { temper: { tenses: 2.6, lasts: 9, turns: 0.38, every: 4.6, head: 1 }, calm: [24, 40], lifts: false, watches: false },
      tail: { temper: { tenses: 1.4, lasts: 5, turns: 0.2, every: 2.5, head: 1 }, calm: [12, 22], lifts: false, watches: false },
    },
    footing: 0.5, isGround: false, perch: { across: 0, along: 0.38 },
  },
  stone: { reach: 0, moods: null, footing: 0.9, isGround: true, perch: { across: 0, along: 0 } },
} as const satisfies Record<string, Nature>;
