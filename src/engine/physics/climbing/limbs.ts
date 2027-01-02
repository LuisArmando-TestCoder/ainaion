/** @central Where hands and feet hold on. Each limb keeps hold of one spot of the hide until the body has gone too far past it, then swings to a new spot found on the hide itself, a little ahead of where it will be needed. A hand always moves together with the foot across from it, and never while the other two are in the air. */
import { type Side, sideSign } from '../../body/anatomy.ts';
import { add, distanceBetween, length, mix, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { Bones, Contact, Hide, Touched } from './hold.ts';
import { CLIMBING } from './plan.ts';

export const HOLDERS = ['handL', 'footR', 'handR', 'footL'] as const;
export type Holder = (typeof HOLDERS)[number];

export interface Hold {
  readonly to: Contact;
  readonly from: Contact | null;
  readonly share: number;
}

export type Holds = Readonly<Record<Holder, Hold>>;

export interface HeldSpot {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly from: Vec3;
  readonly to: Vec3;
  readonly share: number;
}

export interface Bearings {
  readonly root: Touched;
  readonly ahead: Vec3;
  readonly aside: Vec3;
  readonly velocity: Vec3;
  readonly upright: number;
}

const { hands: HANDS, feet: FEET, steps: STEPS } = CLIMBING;
const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;
const isHand = (holder: Holder): boolean => holder.startsWith('hand');
export const sideOf = (holder: Holder): Side => holder.at(-1) as Side;
const PAIRS: readonly (readonly Holder[])[] = [['handL', 'footR'], ['handR', 'footL']];

export const eased = (share: number): number => share * share * (3 - 2 * share);

export function homeOf(holder: Holder, { root, ahead, aside, upright }: Bearings): Vec3 {
  const [along, across] = isHand(holder) ? [HANDS.ahead, HANDS.aside] : [-FEET.behind * (1 - upright) ** FEET.comesUnder, mixed(FEET.aside, FEET.standsAside, upright)];
  return add(root.at, add(scale(ahead, along), scale(aside, sideSign(sideOf(holder)) * across)));
}

export const swingSeconds = (speed: number, upright: number): number => {
  const [least, most] = STEPS.seconds;
  return Math.max(least, Math.min(most, mixed(STEPS.half.wall, STEPS.half.back, upright) / Math.max(speed, 1e-3)));
};

export function spotNear(hide: Hide, bones: Bones, root: Touched, wanted: Vec3): Contact {
  for (const share of [1, 0.6, 0.3]) {
    const goal = mix(root.at, wanted, share);
    const found = hide.grips ? hide.grips(root, sub(goal, root.at), STEPS.reach) : hide.beside(root, sub(goal, root.at), STEPS.reach, bones);
    if (found && distanceBetween(found.at, goal) < hide.farthestRound) return found.contact;
  }
  return root.contact;
}

export const holdsAt = (hide: Hide, bones: Bones, bearings: Bearings): Holds => Object.fromEntries(HOLDERS.map((holder) => [holder, { to: spotNear(hide, bones, bearings.root, homeOf(holder, bearings)), from: null, share: 1 }])) as unknown as Holds;

export function spotOf({ to, from, share }: Hold, bones: Bones, lift: number, facing?: Vec3): HeldSpot {
  const levelled = (normal: Vec3): Vec3 => (facing ? normalize(mix(facing, normal, STEPS.follows)) : normal);
  const goal = to.nowOn(bones);
  if (!from || share >= 1) return { at: goal.at, normal: levelled(goal.normal), from: goal.at, to: goal.at, share: 1 };
  const start = from.nowOn(bones);
  const normal = levelled(normalize(mix(start.normal, goal.normal, share)));
  return { at: add(mix(start.at, goal.at, eased(share)), scale(normal, lift * Math.sin(Math.PI * share))), normal, from: start.at, to: goal.at, share };
}

export function stepHolds(before: Holds, hide: Hide, bones: Bones, bearings: Bearings, seconds: number): Holds {
  const speed = length(bearings.velocity);
  const swing = swingSeconds(speed, bearings.upright);
  const aimedAt = (holder: Holder, share: number): Contact => spotNear(hide, bones, bearings.root, add(homeOf(holder, bearings), scale(bearings.velocity, swing * (1.5 - share))));
  const holds = Object.fromEntries(HOLDERS.map((holder) => {
    const { to, from, share } = before[holder];
    const next = Math.min(1, share + seconds / swing);
    const better = next < STEPS.aimsUntil ? aimedAt(holder, next) : to;
    const isNearby = distanceBetween(better.nowOn(bones).at, to.nowOn(bones).at) < STEPS.corrects;
    return [holder, { to: isNearby ? better : to, from: next < 1 ? from : null, share: next }];
  })) as Record<Holder, Hold>;
  const lagOf = (holder: Holder): number => distanceBetween(holds[holder].to.nowOn(bones).at, homeOf(holder, bearings));
  const isDown = (pair: readonly Holder[]): boolean => pair.every((holder) => holds[holder].share >= 1);
  const ready = PAIRS.map((pair, index) => ({ pair, mayLift: isDown(pair) && isDown(PAIRS[1 - index]!), lag: Math.max(...pair.filter((holder) => !isHand(holder) || bearings.upright < CLIMBING.upright.freesHands).map(lagOf)) }));
  const [latest] = [...ready].sort((a, b) => b.lag - a.lag);
  const allowed = Math.max(STEPS.idles, (speed * swing) / 2);
  if (!latest!.mayLift || latest!.lag <= allowed * 0.98) return holds;
  const swung = latest!.pair.map((holder) => ({ holder, from: holds[holder].to, to: aimedAt(holder, 0) }));
  const leads = swung.some(({ from, to }) => distanceBetween(from.nowOn(bones).at, to.nowOn(bones).at) > STEPS.idles / 2);
  if (leads) swung.forEach(({ holder, from, to }) => (holds[holder] = { from, to, share: 0 }));
  return holds;
}
