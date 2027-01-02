/** @central How a body gives its weight to a seat or a bed. The motion leads it down for as long as it balances over its own feet. Near the seat it lets go: from there its hips, hands, back and heels are weights that fall, with the legs still bearing a share, until what they meet takes up their speed as a damped spring. How stiff that spring is follows from one number, how far the thing gives under a body at rest, so a couch takes one in and a bench stops one short. The trunk swings after with its own inertia, the joints fold by the load they carry (anim/joint-springs.ts), and then the body goes limp. Getting up hands all of it back to the motion without a jump. */
import { type JointSprings, RELAXED, stepJointSprings } from '../anim/joint-springs.ts';
import { type Reclining } from '../anim/lying.ts';
import type { SeatedBody } from '../anim/sitting.ts';
import { type Sprung, sprungTo } from '../mappings/rigging/index.ts';

export const SETTLING = {
  step: 1 / 240,
  letsGo: { least: 0.02, perGive: 1.4 },
  legsBear: 0.45,
  damping: 0.45,
  trunk: { rate: 6.5, damping: 0.8 },
  slides: { rate: 8, damping: 0.9 },
  handGives: 0.012,
  pillowGives: 0.04,
  limpWithin: 2.4,
  gathersWithin: 0.45,
  handsBack: 7,
} as const;

interface Weight extends Sprung<number> {
  readonly isLoose: boolean;
}

interface Led<Shape> {
  readonly shown: Shape;
  readonly motion: Shape;
}

export interface Surface {
  readonly gives: number;
  readonly gravity: number;
}

export interface Lowering extends Surface {
  readonly isRising: boolean;
}

export interface Seated extends Led<SeatedBody> {
  readonly hips: Weight;
  readonly hands: Weight;
  readonly lean: Sprung<number>;
  readonly back: Sprung<number>;
  readonly springs: JointSprings;
  readonly limp: number;
}

export interface Laid extends Led<Reclining> {
  readonly trunk: Weight;
  readonly heels: Weight;
}

const tied = (value: number, before: number, seconds: number): Weight => ({ value, speed: seconds > 0 ? (value - before) / seconds : 0, isLoose: false });
const letsGoAt = (gives: number): number => SETTLING.letsGo.least + SETTLING.letsGo.perGive * gives;

function fallen({ value, speed }: Sprung<number>, { gives, gravity }: Surface, seconds: number): Sprung<number> {
  if (value < gives) return sprungTo({ value, speed }, 0, { rate: Math.sqrt(gravity / gives), damping: SETTLING.damping }, seconds);
  const next = speed - gravity * (1 - SETTLING.legsBear) * seconds;
  return { value: value + next * seconds, speed: next };
}

export function borne(before: Weight, surface: Surface, seconds: number): { readonly weight: Weight; readonly load: number } {
  const steps = Math.max(1, Math.ceil(seconds / SETTLING.step));
  let now: Sprung<number> = before;
  for (let step = 0; step < steps; step++) now = fallen(now, surface, seconds / steps);
  return { weight: { ...now, isLoose: true }, load: seconds > 0 ? Math.max(0, now.speed - before.speed) / (seconds * surface.gravity) : 0 };
}

const handedBack = (shown: number, was: number, motion: number, seconds: number): number => motion + (shown - was) * Math.exp(-SETTLING.handsBack * seconds);

function weighed(before: Weight, [was, led]: readonly [number, number], surface: Lowering, mayLetGo: boolean, seconds: number): { readonly weight: Weight; readonly load: number } {
  if (surface.isRising) return { weight: tied(handedBack(before.value, was, led, seconds), before.value, seconds), load: 0 };
  if (before.isLoose) return borne(before, surface, seconds);
  const isNear = mayLetGo && led < was && led < letsGoAt(surface.gives);
  return { weight: { ...tied(led, before.value, seconds), isLoose: isNear }, load: 0 };
}

export function settledAt(motion: SeatedBody): Seated {
  const still = (value: number): Weight => ({ value, speed: 0, isLoose: false });
  return { shown: motion, motion, hips: still(motion.hips), hands: still(motion.hands), lean: still(motion.lean), back: still(motion.back), springs: RELAXED, limp: 0 };
}

export function stepSettled(before: Seated, motion: SeatedBody, rest: SeatedBody, surface: Lowering, seconds: number): Seated {
  const { motion: was } = before;
  const { weight: hips, load } = weighed(before.hips, [was.hips, motion.hips], surface, true, seconds);
  const isLoose = hips.isLoose && before.hips.isLoose;
  const hands = weighed(before.hands, [was.hands, motion.hands], { ...surface, gives: SETTLING.handGives }, isLoose, seconds).weight;
  const swung = (own: Sprung<number>, from: number, to: number, end: number, spring: typeof SETTLING.trunk | typeof SETTLING.slides): Sprung<number> => (isLoose ? sprungTo(own, end, spring, seconds) : tied(handedBack(own.value, from, to, seconds), own.value, seconds));
  const lean = swung(before.lean, was.lean, motion.lean, rest.lean, SETTLING.trunk);
  const back = swung(before.back, was.back, motion.back, rest.back, SETTLING.slides);
  const springs = stepJointSprings(before.springs, load, seconds);
  const limp = Math.max(0, Math.min(1, before.limp + (isLoose ? seconds / SETTLING.limpWithin : -seconds / SETTLING.gathersWithin)));
  const shown: SeatedBody = { hips: hips.value, back: back.value, lean: lean.value + springs.bent.spine.value[0], hands: hands.value, nod: springs.bent.neck.value[0], limp: limp * limp * (3 - 2 * limp) };
  return { shown, motion, hips, hands, lean, back, springs, limp };
}

export function laidAt(motion: Reclining): Laid {
  const still = (value: number): Weight => ({ value, speed: 0, isLoose: false });
  return { shown: motion, motion, trunk: still(motion.trunk), heels: still(motion.heels) };
}

export function stepLaid(before: Laid, motion: Reclining, surface: Lowering, isSinking: boolean, seconds: number): Laid {
  const { motion: was } = before;
  const trunk = weighed(before.trunk, [was.trunk, motion.trunk], { ...surface, gives: SETTLING.pillowGives }, isSinking, seconds).weight;
  const heels = weighed(before.heels, [was.heels, motion.heels], surface, isSinking, seconds).weight;
  return { shown: { trunk: trunk.value, heels: heels.value }, motion, trunk, heels };
}
