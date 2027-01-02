/** @central Hanging from an edge and getting up on it. The being catches an edge that is within reach of its hands and its weight swings there: gravity pulls it down, the arms hold like stiff springs that can only pull, and the legs meet the wall. When it wants up it goes through four efforts, `EFFORTS`: it pulls the chest to the edge, leans over and presses itself up on straight arms, sets a foot on top, and stands. `ahead` and `up` are where the weight is, measured from the edge; each effort takes over the speed the last one left, so the weight never jumps. Whoever waits there rests one hand after the other, by the same rule as on a wall, and the legs are pendulums below the hips. The poses are in anim/hanging.ts. */
import type { HoldStage } from '../anim/hanging.ts';
import { type Side, sideSign } from '../body/anatomy.ts';
import { hungLimb, PERSON, type Sprung } from '../mappings/rigging/index.ts';
import type { Vec3 } from '../math/vec3.ts';
import { type BodyHang, restingHang, stepHang } from './climbing/body-hang.ts';

export interface Weight {
  readonly ahead: number;
  readonly up: number;
  readonly aheadSpeed: number;
  readonly upSpeed: number;
}

export interface Hold {
  readonly stage: HoldStage;
  readonly seconds: number;
  readonly held: number;
  readonly weight: Weight;
  readonly from: Weight;
  readonly edge: Vec3;
  readonly grips: Readonly<Record<Side, Vec3>>;
  readonly lead: Side;
  readonly body: BodyHang;
  readonly legs: Readonly<Record<Side, Sprung<Vec3>>>;
}

export const HANG = {
  tall: 1,
  reach: { lowest: 1.3, highest: 1.84 },
  jumpsTo: 2.72,
  springsTo: 2.2,
  springsPast: 0.15,
  slackAbove: -0.64,
  catchKeeps: 0.45,
  catchesFor: 0.2,
  rests: 0.3,
  grip: { ahead: -0.1, up: -0.02 },
  arms: { length: 0.69, stiffness: 330, damping: 26 },
  wall: { stands: 0.23, stiffness: 220, damping: 24 },
  sways: 1.6,
  fastestIn: 1.5,
  onTop: 0.26,
  looks: { nearest: 0.1, farthest: 0.75, every: 0.05, halvings: 8 },
  handsApart: 0.19,
  top: { just: 0.1, room: 0.4, evenWithin: 0.3 },
  substeps: 4,
  restsHands: { after: 6, every: 5 },
  legs: { L: { metres: 0.8, damping: 0.1 }, R: { metres: 0.7, damping: 0.12 } },
} as const;

interface Effort {
  readonly stage: HoldStage;
  readonly seconds: number;
  readonly to: Weight;
}

export const EFFORTS: readonly Effort[] = [
  { stage: 'pulling', seconds: 0.5, to: { ahead: -0.23, up: -0.48, aheadSpeed: 0.15, upSpeed: 1 } },
  { stage: 'pressing', seconds: 0.44, to: { ahead: -0.23, up: 0.02, aheadSpeed: 0.5, upSpeed: 0.8 } },
  { stage: 'stepping', seconds: 0.56, to: { ahead: 0.2, up: 0.75, aheadSpeed: 0.45, upSpeed: 1.4 } },
  { stage: 'standing', seconds: 0.5, to: { ahead: 0.26, up: 1, aheadSpeed: 0, upSpeed: 0 } },
];

const effortOf = (stage: HoldStage): Effort | undefined => EFFORTS.find((effort) => effort.stage === stage);
export const lastsFor = (stage: HoldStage): number => effortOf(stage)?.seconds ?? Infinity;

const UP: Vec3 = [0, 1, 0];
const OFF_THE_WALL: Vec3 = [0, 0, -1];
const ASIDE: Vec3 = [1, 0, 0];
const LEG_AT_REST: Sprung<Vec3> = { value: [0, -1, 0], speed: [0, 0, 0] };
const gripOf = (side: Side): { readonly at: Vec3; readonly share: number } => ({ at: [sideSign(side) * HANG.handsApart, 0, 0], share: 1 });
const GRIPS = { handL: gripOf('L'), handR: gripOf('R') };

export const isWithinReach = (height: number): boolean => height >= HANG.reach.lowest && height <= HANG.reach.highest;

export function caught(at: Pick<Hold, 'edge' | 'grips' | 'lead' | 'weight'>): Hold {
  return { ...at, stage: at.weight.up > HANG.slackAbove ? 'pulling' : 'hanging', seconds: 0, held: 0, from: at.weight, body: restingHang(UP), legs: { L: LEG_AT_REST, R: LEG_AT_REST } };
}

export type Profile = (ahead: number, aside: number) => number;

export interface Rim {
  readonly ahead: number;
  readonly top: number;
}

export function rimAhead(heightAt: Profile, aside: number, lowest: number): Rim | null {
  const { nearest, farthest, every, halvings } = HANG.looks;
  const { just, room, evenWithin } = HANG.top;
  let [before, after]: [number, number] = [0, nearest];
  while (after <= farthest && heightAt(after, aside) < lowest) [before, after] = [after, after + every];
  if (after > farthest) return null;
  for (let halving = 0; halving < halvings; halving++) {
    const middle = (before + after) / 2;
    if (heightAt(middle, aside) < lowest) before = middle;
    else after = middle;
  }
  const top = heightAt(after + just, aside);
  const isRoomy = [HANG.onTop, room].every((metres) => Math.abs(heightAt(after + metres, aside) - top) <= evenWithin);
  return isRoomy && top >= lowest ? { ahead: after, top } : null;
}

function hung(weight: Weight, seconds: number, gravity: number): Weight {
  const { grip, arms, wall, sways, substeps } = HANG;
  const tick = seconds / substeps;
  let { ahead, up, aheadSpeed, upSpeed } = weight;
  for (let each = 0; each < substeps; each++) {
    const [across, above] = [ahead - grip.ahead, up - grip.up];
    const far = Math.max(1e-6, Math.hypot(across, above));
    const outward = (aheadSpeed * across + upSpeed * above) / far;
    const pull = far > arms.length ? Math.max(0, arms.stiffness * (far - arms.length) + arms.damping * outward) : 0;
    const inWall = ahead + wall.stands;
    const braced = inWall > 0 ? Math.max(0, wall.stiffness * inWall + wall.damping * aheadSpeed) : 0;
    aheadSpeed += (-(pull * across) / far - braced - sways * aheadSpeed) * tick;
    upSpeed += (-(pull * above) / far - gravity) * tick;
    ahead += aheadSpeed * tick;
    up += upSpeed * tick;
  }
  return { ahead, up, aheadSpeed, upSpeed };
}

function between(from: number, fromSpeed: number, to: number, toSpeed: number, lasts: number, share: number): { readonly at: number; readonly speed: number } {
  const [square, cube] = [share * share, share ** 3];
  const at = (2 * cube - 3 * square + 1) * from + (cube - 2 * square + share) * lasts * fromSpeed + (3 * square - 2 * cube) * to + (cube - square) * lasts * toSpeed;
  const speed = ((6 * square - 6 * share) * (from - to)) / lasts + (3 * square - 4 * share + 1) * fromSpeed + (3 * square - 2 * share) * toSpeed;
  return { at, speed };
}

function heaved(hold: Hold, { to, seconds: lasts }: Effort, seconds: number): Weight {
  const share = Math.min(1, seconds / lasts);
  const { from } = hold;
  const ahead = between(from.ahead, from.aheadSpeed, to.ahead, to.aheadSpeed, lasts, share);
  const up = between(from.up, from.upSpeed, to.up, to.upSpeed, lasts, share);
  return { ahead: ahead.at, aheadSpeed: ahead.speed, up: up.at, upSpeed: up.speed };
}

function handAtRest({ stage, seconds }: Hold, wish: Wish): Side | null {
  const { after, every } = HANG.restsHands;
  if (stage !== 'hanging' || wish !== 'stay' || seconds < after) return null;
  return Math.floor((seconds - after) / every) % 2 === 0 ? 'R' : 'L';
}

function swung(hold: Hold, weight: Weight, wish: Wish, seconds: number, gravity: number): Pick<Hold, 'body' | 'legs'> {
  const quickening: Vec3 = [0, (weight.upSpeed - hold.weight.upSpeed) / seconds, (weight.aheadSpeed - hold.weight.aheadSpeed) / seconds];
  const body = stepHang(hold.body, { up: UP, normal: OFF_THE_WALL, aside: ASIDE, gravity, quickening, upright: 0, spots: GRIPS, lets: handAtRest(hold, wish), hurries: wish === 'up' }, seconds);
  const hipsQuicken = ((body.trail[1]!.speed - hold.body.trail[1]!.speed) / seconds) * PERSON.hangs.under;
  const pull: Vec3 = [-hipsQuicken, -Math.max(0, gravity + quickening[1]), -quickening[2]];
  const legOn = (side: Side): Sprung<Vec3> => hungLimb(hold.legs[side], pull, HANG.legs[side], seconds);
  return { body, legs: { L: legOn('L'), R: legOn('R') } };
}

export type Wish = 'up' | 'stay' | 'off';

export interface HoldStep {
  readonly hold: Hold | null;
  readonly weight: Weight;
  readonly isUp: boolean;
}

export function stepHold(hold: Hold, wish: Wish, seconds: number, gravity: number): HoldStep {
  const spent = { ...hold, seconds: hold.seconds + seconds, held: hold.held + seconds };
  const effort = effortOf(hold.stage);
  if (effort === undefined) {
    if (wish === 'off') return { hold: null, weight: hold.weight, isUp: false };
    const weight = hung(hold.weight, seconds, gravity);
    const swings = swung(hold, weight, wish, seconds, gravity);
    const holdsWithBoth = swings.body.frees.L === 0 && swings.body.frees.R === 0;
    const isRested = spent.seconds >= HANG.rests && weight.upSpeed > -0.15;
    if (wish === 'up' && isRested && holdsWithBoth) return { hold: { ...spent, ...swings, stage: 'pulling', seconds: 0, weight, from: weight }, weight, isUp: false };
    return { hold: { ...spent, ...swings, weight }, weight, isUp: false };
  }
  const weight = heaved(hold, effort, spent.seconds);
  const swings = swung(hold, weight, wish, seconds, gravity);
  if (spent.seconds < effort.seconds) return { hold: { ...spent, ...swings, weight }, weight, isUp: false };
  const next = EFFORTS[EFFORTS.indexOf(effort) + 1];
  if (next === undefined) return { hold: null, weight, isUp: true };
  return { hold: { ...spent, ...swings, stage: next.stage, seconds: 0, weight, from: weight }, weight, isUp: false };
}
