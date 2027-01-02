/** @central How somebody in deep water gets onto a board that floats beside them, in the frame of its deck: y up from it, z across it and away from the swimmer. The hands take the edge, a kick and a pull bring the chest over it, then come a knee, a foot, the other foot, and the body rises. It is a row of stances as in anim/getting-up.ts. `entersAt` tells where in it somebody begins whose feet reach the ground and whose hips are higher already, so that wading deeper passes into swimming without a border. */
import { LIMB, type BodyPose, type Side } from '../body/anatomy.ts';
import { smoothstep } from '../math/smoothstep.ts';
import type { Vec3 } from '../math/vec3.ts';
import { type RisingFoot, type RisingHand, type RisingStance, stanceIn, stancePose, trackOf } from './getting-up.ts';

const SOLE = LIMB.ankleHeight + 0.007;
const PALM = 0.1;
const DOWN: Vec3 = [0.12, -1, 0.35];
const AHEAD: Vec3 = [0.3, 0.3, 1];
const FLAT: Vec3 = [0.1, -0.35, 0.95];
const foot = (at: Vec3, dips: number, knee: Vec3): RisingFoot => ({ at, dips, knee });
const hand = (at: Vec3, bears: number, elbow: Vec3): RisingHand => ({ at, bears, fingers: FLAT, elbow });
const both = <T>(each: T): { readonly lead: T; readonly other: T } => ({ lead: each, other: each });

const STANCES: readonly RisingStance[] = [
  { by: 0, hips: [-0.68, -0.52], pitch: 0.12, curl: 0, nod: -0.2, feet: both(foot([0.11, -1.42, -0.66], 0.9, DOWN)), hands: both(hand([0.2, PALM, -0.07], 1, [0.7, -0.9, -0.3])) },
  { by: 0.24, hips: [-0.42, -0.6], pitch: 0.42, curl: 0.05, nod: -0.4, feet: both(foot([0.11, -1.1, -0.98], 1.4, DOWN)), hands: both(hand([0.22, PALM, -0.02], 1, [1, -0.5, -0.4])) },
  { by: 0.42, hips: [0.02, -0.44], pitch: 1.1, curl: 0, nod: -0.5, feet: both(foot([0.12, -0.3, -1.16], 1.8, DOWN)), hands: both(hand([0.28, PALM, 0.04], 1, [1, 0.2, -0.7])) },
  { by: 0.56, hips: [0.36, -0.26], pitch: 1.2, curl: 0, nod: -0.5, feet: { lead: foot([0.2, 0.1, -0.36], 1.7, [0.3, -0.4, 1]), other: foot([0.12, -0.05, -0.98], 1.8, DOWN) }, hands: both(hand([0.28, PALM, 0.08], 1, [1, 0.3, -0.7])) },
  { by: 0.69, hips: [0.45, -0.2], pitch: 1, curl: 0.1, nod: -0.4, feet: { lead: foot([0.27, SOLE, 0], 0, AHEAD), other: foot([0.13, 0.12, -0.5], 1.5, DOWN) }, hands: { lead: hand([0.34, 0.25, 0.2], 0.3, [0.9, 0.1, -0.7]), other: hand([0.22, PALM, 0.08], 1, [1, 0.3, -0.7]) } },
  { by: 0.84, hips: [0.52, -0.08], pitch: 0.75, curl: 0.1, nod: -0.3, feet: both(foot([0.27, SOLE, 0], 0, AHEAD)), hands: both(hand([0.36, 0.5, 0.3], 0, [0.8, -0.2, -0.7])) },
  { by: 1, hips: [0.74, -0.03], pitch: 0.3, curl: 0.05, nod: -0.15, feet: both(foot([0.27, SOLE, 0], 0, AHEAD)), hands: both(hand([0.42, 0.72, 0.25], 0, [0.8, -0.3, -0.7])) },
];

export const CLIMBING_ABOARD = { seconds: 2.9, stances: STANCES, onDeck: { lead: [0.57, 0.69], other: [0.71, 0.83] }, rises: [0.8, 1], kicks: { metres: 0.11, perSecond: 2.4, until: 0.5 } } as const;

const TRACK = trackOf(STANCES);
const LEVEL = (): number => 0;

export function climbingAboard(share: number, lead: Side, seconds: number): BodyPose {
  const { metres, perSecond, until } = CLIMBING_ABOARD.kicks;
  const stance = stanceIn(TRACK, share);
  const kick = Math.sin(seconds * perSecond * Math.PI * 2) * metres * (1 - smoothstep(until * 0.6, until, share));
  const kicked = (each: RisingFoot, by: number): RisingFoot => ({ ...each, at: [each.at[0], each.at[1], each.at[2] + by] });
  return stancePose({ ...stance, feet: { lead: kicked(stance.feet.lead, kick), other: kicked(stance.feet.other, -kick) } }, lead, LEVEL);
}

export const pressingAboard = (share: number): number => Math.max(0, Math.min(1, stanceIn(TRACK, share).hands.other.bears));

export function entersAt(hipsOverDeck: number): number {
  const next = STANCES.findIndex(({ hips }) => hips[0] > hipsOverDeck);
  if (next <= 0) return 0;
  const [before, after] = [STANCES[next - 1]!, STANCES[next]!];
  const latest = CLIMBING_ABOARD.onDeck.lead[0] - 0.12;
  return Math.min(latest, before.by + ((after.by - before.by) * (hipsOverDeck - before.hips[0])) / (after.hips[0] - before.hips[0]));
}
