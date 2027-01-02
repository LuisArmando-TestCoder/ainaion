/** @central How somebody in the water gets onto a board that floats beside them, in the frame of its deck: y up from it, z across it and away from the swimmer. Both hands close on the far edge, a kick and a pull bring the chest over it, the arms press the hips up, one knee and then the other come to rest on the deck between the hands, the hands let go as the trunk comes up over the knees, one foot steps forward, and over it the body rises and brings the other. The trunk is a row of stances as in anim/getting-up.ts; `CLIMBING_ABOARD.holds` says when each hand, knee and foot takes hold and lets go, and physics/borne-climb.ts puts them exactly there. `entersAt` tells where in it somebody begins whose feet reach the ground and whose hips are higher already, so that wading deeper passes into swimming without a border. */
import { LIMB, type BodyPose, type Side } from '../body/anatomy.ts';
import { smoothstep } from '../math/smoothstep.ts';
import type { Vec3 } from '../math/vec3.ts';
import { type RisingFoot, type RisingHand, type RisingStance, stanceIn, stancePose, trackOf } from './getting-up.ts';

const SOLE = LIMB.ankleHeight + 0.007;
const DOWN: Vec3 = [0.15, -1, 0.35];
const AHEAD: Vec3 = [0.3, 0.3, 1];
const FLAT: Vec3 = [0, -0.2, 1];
const ELBOWS_OUT: Vec3 = [1, -0.9, -0.3];
const ELBOWS_BACK: Vec3 = [0.15, 0.3, -1];
const foot = (at: Vec3, dips: number, knee: Vec3): RisingFoot => ({ at, dips, knee });
const hand = (at: Vec3, elbow: Vec3 = ELBOWS_BACK): RisingHand => ({ at, bears: 0, fingers: FLAT, elbow });
const both = <T>(each: T): { readonly lead: T; readonly other: T } => ({ lead: each, other: each });
const hauling = both(hand([0.15, 0.06, -0.01], ELBOWS_OUT));
const pressing = both(hand([0.15, 0.09, 0.03]));

const STANCES: readonly RisingStance[] = [
  { by: 0, hips: [-0.43, -0.53], pitch: 0.2, curl: 0, nod: -0.25, feet: both(foot([0.11, -1.34, -0.68], 0.9, DOWN)), hands: hauling },
  { by: 0.2, hips: [-0.33, -0.58], pitch: 0.42, curl: 0.05, nod: -0.45, feet: both(foot([0.11, -1.02, -0.88], 1.4, DOWN)), hands: hauling },
  { by: 0.34, hips: [-0.11, -0.59], pitch: 0.72, curl: 0.05, nod: -0.5, feet: both(foot([0.12, -0.6, -1.08], 1.7, DOWN)), hands: hauling },
  { by: 0.44, hips: [0.24, -0.45], pitch: 0.95, curl: 0.3, nod: -0.55, feet: both(foot([0.13, -0.42, -0.98], 1.7, DOWN)), hands: hauling },
  { by: 0.54, hips: [0.3, -0.37], pitch: 0.85, curl: 0.5, nod: -0.55, feet: { lead: foot([0.07, 0.07, -0.43], 1.7, DOWN), other: foot([0.13, -0.25, -0.82], 1.7, DOWN) }, hands: pressing },
  { by: 0.64, hips: [0.37, -0.24], pitch: 1.1, curl: 0.5, nod: -0.6, feet: both(foot([0.07, 0.07, -0.42], 1.7, DOWN)), hands: pressing },
  { by: 0.73, hips: [0.42, -0.1], pitch: 0.12, curl: 0.35, nod: -0.25, feet: both(foot([0.07, 0.07, -0.42], 1.7, AHEAD)), hands: both(hand([0.36, 0.42, 0.22])) },
  { by: 0.81, hips: [0.44, -0.08], pitch: 0.05, curl: 0.35, nod: -0.2, feet: { lead: foot([0.07, 0.07, -0.42], 1.6, AHEAD), other: foot([0.27, SOLE, 0], 0, AHEAD) }, hands: both(hand([0.38, 0.5, 0.2])) },
  { by: 1, hips: [0.68, -0.05], pitch: 0.2, curl: 0.3, nod: -0.2, feet: both(foot([0.3, SOLE, 0], 0, AHEAD)), hands: both(hand([0.38, 0.62, 0.2])) },
];

export const CLIMBING_ABOARD = {
  seconds: 4.5,
  stances: STANCES,
  holds: {
    hands: { takes: [0.02, 0.25], lets: [0.65, 0.72] },
    knees: { lead: { takes: [0.41, 0.58], lets: [0.82, 0.87] }, other: { takes: [0.53, 0.67], lets: [0.71, 0.75] } },
    feet: { lead: { takes: [0.81, 0.94] }, other: { takes: [0.69, 0.82] } },
  },
  rises: [0.81, 1],
  enters: 0.28,
  kicks: { metres: 0.11, perSecond: 2.4, until: 0.5 },
} as const;

const TRACK = trackOf(STANCES);
const LEVEL = (): number => 0;

export type Role = 'lead' | 'other';

export interface Kneeling {
  readonly bears: number;
  readonly isLeaving: boolean;
}

export interface Holding {
  readonly hands: number;
  readonly knees: Readonly<Record<Role, Kneeling>>;
  readonly feet: Readonly<Record<Role, number>>;
}

const during = (share: number, [from, to]: readonly [number, number]): number => smoothstep(from, to, share);

export function holdingAt(share: number, sinceStart: number): Holding {
  const { hands, knees, feet } = CLIMBING_ABOARD.holds;
  const kneels = ({ takes, lets }: (typeof knees)[Role]): Kneeling => ({ bears: during(share, takes) * (1 - during(share, lets)), isLeaving: share > lets[0] });
  return {
    hands: during(sinceStart, hands.takes) * (1 - during(share, hands.lets)),
    knees: { lead: kneels(knees.lead), other: kneels(knees.other) },
    feet: { lead: during(share, feet.lead.takes), other: during(share, feet.other.takes) },
  };
}

export function climbingAboard(share: number, lead: Side, seconds: number): BodyPose {
  const { metres, perSecond, until } = CLIMBING_ABOARD.kicks;
  const stance = stanceIn(TRACK, share);
  const kick = Math.sin(seconds * perSecond * Math.PI * 2) * metres * (1 - smoothstep(until * 0.6, until, share));
  const kicked = (each: RisingFoot, by: number): RisingFoot => ({ ...each, at: [each.at[0], each.at[1], each.at[2] + by] });
  return stancePose({ ...stance, feet: { lead: kicked(stance.feet.lead, kick), other: kicked(stance.feet.other, -kick) } }, lead, LEVEL);
}

export function entersAt(hipsOverDeck: number): number {
  const next = STANCES.findIndex(({ hips }) => hips[0] > hipsOverDeck);
  if (next <= 0) return next < 0 ? CLIMBING_ABOARD.enters : 0;
  const [before, after] = [STANCES[next - 1]!, STANCES[next]!];
  return Math.min(CLIMBING_ABOARD.enters, before.by + ((after.by - before.by) * (hipsOverDeck - before.hips[0])) / (after.hips[0] - before.hips[0]));
}
