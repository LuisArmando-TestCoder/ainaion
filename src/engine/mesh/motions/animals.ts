/** @central Which baked movements the animals have, each in the sheet of its tier. An animal is `tracked` if it touches the world or the players in any way: the night butterflies flee and keep clear of giants, the red bats slip past the being. All others are `shown`: where they are follows from the time alone. The movements of the people are baked in anim/people-motion.ts. */
import { BUTTERFLIES } from '../../world/butterflies.ts';
import { SUNWINGS } from '../../world/sunwings.ts';
import { batMotion } from './bat.ts';
import { baked, laidInOrder, type Motion, type MotionSheet, type MotionTier } from '../../math/baked-motion.ts';
import { wingMotion } from './wings.ts';

export type AnimalTier = Exclude<MotionTier, 'players'>;

export const WING_BEATS = {
  meadow: { raised: 0.35, swings: 0.95, halfLength: BUTTERFLIES.halfLength, span: BUTTERFLIES.wingSpan, moments: 32, sinks: 0.02, glide: { raised: 0.45, moods: 4 } },
  sunRays: { raised: 0.4, swings: 0.9, halfLength: SUNWINGS.halfLength, span: SUNWINGS.wingSpan, moments: 32 },
  farCaves: { raised: 0.35, swings: 0.95, halfLength: 0.9, span: 1.2, moments: 32 },
  night: { raised: 0.3, swings: 1.15, halfLength: 0.22, span: 0.3, moments: 32, bodyBobs: 0.12 },
} as const;

const ANIMALS = {
  shown: { meadowButterfly: wingMotion(WING_BEATS.meadow), sunwing: wingMotion(WING_BEATS.sunRays), caveButterfly: wingMotion(WING_BEATS.farCaves) },
  tracked: { nightwing: wingMotion(WING_BEATS.night), bat: batMotion() },
} as const satisfies Readonly<Record<AnimalTier, Readonly<Record<string, Motion>>>>;

export const ANIMAL_MOTIONS = { shown: laidInOrder(ANIMALS.shown), tracked: laidInOrder(ANIMALS.tracked) } as const;

export const bakedAnimals = (tier: AnimalTier): MotionSheet => baked(tier, Object.values<Motion>(ANIMALS[tier]));
