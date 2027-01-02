/** @central The painted tree at the heart of a sanctuary: a trunk on buttress roots, limbs that colonise the space of its crown, low and wide like a jungle umbrella tree, and flat clouds of leaves laid as strokes of pink, coral and cream over plum shade. Strands of climbers hang from the clouds, and petals that fell have caught in the bark of the trunk. Every stroke, bark included, can leave the tree on its own, which is how it turns to paint, and is born at its own moment, which is how it grows back. The seed of the plan fixes the mature form. */
import type { Vec3 } from '../../math/vec3.ts';
import { createLimbFamily, type JointPatch, limbLine, pixelFrom, type SeenBetween, surfaceOn, turnToward, WOOD_FORMS } from '../../mappings/geometry/index.ts';
import type { FloraPaint } from '../../world/sanctuary-paint.ts';
import { TREE_PAINT } from '../../world/sanctuary-paint.ts';
import { diceOf, SANCTUARY, type Dice } from '../../world/sanctuary-plan.ts';
import { FULL_TURN } from '../../world/turns.ts';
import { roundedLine, softenedLine } from '../curve.ts';
import { colonised, type Node, rootsFrom } from './growth-rules.ts';
import { hurried } from '../../math/patience.ts';
import { LIMB_LAID, unitOf, type Brush, type Coat } from './brush.ts';
import { at, onward, outward, pick, plus, spread, UP } from './polar.ts';
import type { Chore } from './stone.ts';
import { hangStrand, type StrandPaint } from './vines.ts';

export const TREE = {
  trunkHeight: 5.2,
  trunkSunk: 1,
  dabsPerSquareMetre: 10,
  dabWide: 0.44,
  dabTall: 0.76,
  strands: 90,
  strandsEachChore: 15,
  clearOfHeads: 2.35,
  caughtPetals: 260,
  pointsPerCloud: 13,
  seenFrom: 2.5,
  boughsSeenFrom: 6,
  trunkLaid: { around: 40, along: 48 },
  limbChores: 6,
  jointChores: 90,
  jointStepsEachChore: 3,
  hiddenUnder: 0.06,
} as const;

export const SANCTUARY_ROOTS = {
  count: [7, 8],
  spread: [3, 4.8],
  rises: 1.3,
  buried: 0.32,
  wide: 0.36,
  fine: 0.05,
  tapers: 1.15,
  winds: 0.8,
  nodes: 12,
  leaves: { from: 0.12, to: 0.5, by: 0.22, thin: 0.55 },
  forks: { levels: 1, from: [0.25, 0.45], opens: [0.5, 0.9], keeps: 0.8, long: [0.8, 1.1] },
} as const;

const BORN = { trunk: [0.3, 0.4], limbs: [0.36, 0.62], caughtPetals: 0.45, clouds: [0.58, 0.78], strands: [0.74, 0.83] } as const;

interface Cloud {
  readonly at: Vec3;
  readonly wide: number;
  readonly tall: number;
}

const TIERS = [
  { count: 1, radius: 0, height: 10.9, wide: 3, tall: 1.35 },
  { count: 6, radius: 3.3, height: 9.9, wide: 2.5, tall: 1.15 },
  { count: 9, radius: 5.9, height: 8.3, wide: 2.15, tall: 0.95 },
] as const;

export function cloudsOf(seed: number, base: number): readonly Cloud[] {
  const dice = diceOf(seed, 100);
  return TIERS.flatMap(({ count, radius, height, wide, tall }) => {
    const first = dice() * FULL_TURN;
    return Array.from({ length: count }, (_, index): Cloud => {
      const angle = first + ((index + spread(dice, 0.22)) / count) * FULL_TURN;
      const size = 1 + spread(dice, 0.18);
      return { at: at(radius * (1 + spread(dice, 0.14)), angle, base + height + spread(dice, 0.7)), wide: wide * size, tall: tall * size };
    });
  });
}

const BARK_LIFT = 0.02;
const bornIn = ([from, to]: readonly [number, number], share: number): number => from + (to - from) * share;

function trunkGirth(share: number): number {
  return SANCTUARY.trunkRadius * (1 - 0.42 * share) + 0.35 * Math.exp(-share * 9);
}

function freePoints(clouds: readonly Cloud[], dice: Dice): readonly Vec3[] {
  return clouds.flatMap(({ at: middle, wide, tall }) =>
    Array.from({ length: TREE.pointsPerCloud }, (): Vec3 => {
      const angle = dice() * FULL_TURN;
      const reach = Math.sqrt(dice()) * wide * 0.85;
      return [middle[0] + Math.cos(angle) * reach, middle[1] + spread(dice, 0.4) * tall - 0.15 * tall, middle[2] + Math.sin(angle) * reach];
    }));
}

const seenOver = (closest: number): SeenBetween => ({ first: pixelFrom(closest), last: pixelFrom(LIMB_LAID.until) });

function trunkChores(brush: Brush, base: number, clouds: readonly Cloud[], dice: Dice): readonly Chore[] {
  const lean: Vec3 = [spread(dice, 0.5), 0, spread(dice, 0.5)];
  const colour = pick(TREE_PAINT.bark, dice());
  const barkCoat = (): Coat => ({ colour, stuff: 'bark', own: dice() });
  const heart = (share: number): Vec3 => [lean[0] * Math.sin(share * 2.4), base + TREE.trunkHeight * share, lean[2] * Math.sin(share * 3)];
  const tenths = Array.from({ length: 11 + TREE.trunkSunk }, (_, index) => (index - TREE.trunkSunk) / 10);
  const trunk = limbLine({ points: tenths.map(heart), girths: tenths.map((share) => trunkGirth(Math.max(0, share)) * 0.88) }, dice());
  const layTrunk = (): void => brush.limb({ line: trunk, form: 'trunk', bornAt: (share) => bornIn(BORN.trunk, share), closest: TREE.seenFrom, most: TREE.trunkLaid }, barkCoat());
  const family = createLimbFamily();
  family.add({ line: trunk, form: WOOD_FORMS.trunk, most: TREE.trunkLaid, seen: seenOver(TREE.seenFrom) });
  const roots = rootsFrom(SANCTUARY_ROOTS, trunk.stout, SANCTUARY_ROOTS.rises, dice);
  const layRoot = (root: readonly Node[]): void => {
    const line = limbLine(roundedLine({ points: softenedLine(root.map(({ at: [x, y, z] }): Vec3 => [x, base + y, z]), 1), girths: root.map(({ wide }) => wide) }, 2), dice());
    brush.limb({ line, form: 'root', bornAt: (share) => bornIn(BORN.trunk, root[0]!.born + (1 - root[0]!.born) * share), closest: TREE.seenFrom }, barkCoat());
    family.add({ line, form: WOOD_FORMS.root, seen: seenOver(TREE.seenFrom) });
  };
  const crotch = [0.7, 0.8, 0.9, 1].map(heart);
  let limbs: ReturnType<typeof colonised> = [];
  const layBough = (limb: (typeof limbs)[number]): void => {
    const line = limbLine({ points: softenedLine(limb.map(({ at: middle }) => middle), 2), girths: limb.map(({ wide }) => wide) }, dice());
    brush.limb({ line, form: 'bough', bornAt: (share) => bornIn(BORN.limbs, limb[Math.round(share * (limb.length - 1))]!.born), closest: TREE.boughsSeenFrom }, barkCoat());
    family.add({ line, form: WOOD_FORMS.bough, seen: seenOver(TREE.boughsSeenFrom) });
  };
  const surface = surfaceOn(trunk, WOOD_FORMS.trunk);
  const catchPetal = (): void => {
    const share = bornIn([TREE.trunkSunk / (tenths.length - 1), 1], dice() ** 1.2);
    const angle = dice() * FULL_TURN;
    brush.dab({ at: plus(surface(share, turnToward(trunk.ringAt(share), outward(angle))), outward(angle), BARK_LIFT), normal: outward(angle), along: unitOf(plus(UP, onward(angle), spread(dice, 0.3))), wide: 0.05 + dice() * 0.04, tall: 0.09 + dice() * 0.06 }, { colour: pick(TREE_PAINT.lit, dice()), stuff: 'canopy', own: dice(), born: BORN.caughtPetals, isPetal: true });
  };
  const joints = family.joints(() => seenOver(TREE.seenFrom), LIMB_LAID.most);
  const overGround = (patch: JointPatch): JointPatch => ({ ...patch, triangles: patch.triangles.filter((_, index) => {
    const face = index - (index % 3);
    return [0, 1, 2].some((corner) => patch.corners[patch.triangles[face + corner]!]!.at[1] > base - TREE.hiddenUnder);
  }) });
  let laid: readonly JointPatch[] | undefined;
  const stepJoints = (): void => {
    for (let step = 0; step < TREE.jointStepsEachChore && !laid; step++) laid = joints.next().value ?? undefined;
  };
  return [
    layTrunk,
    () => roots.forEach(layRoot),
    () => {
      limbs = colonised(crotch, freePoints(clouds, dice), { stout: trunkGirth(0.7) * 0.68, fine: 0.035 }, dice);
    },
    ...Array.from({ length: TREE.limbChores }, (_, chore) => () => limbs.forEach((limb, index) => {
      if (index % TREE.limbChores === chore) layBough(limb);
    })),
    ...Array.from({ length: TREE.jointChores }, () => stepJoints),
    () => brush.joints((laid ?? hurried(joints)).map(overGround)),
    () => Array.from({ length: TREE.caughtPetals }, catchPetal).length,
  ];
}

function paintCloud(brush: Brush, cloud: Cloud, dice: Dice): void {
  const area = 2 * Math.PI * cloud.wide * (cloud.wide + 2 * cloud.tall) * 0.7;
  const count = Math.round(area * TREE.dabsPerSquareMetre);
  const own = Math.floor(dice() * TREE_PAINT.lit.length);
  const lit = (roll: number): Coat['colour'] => (roll < 0.62 ? TREE_PAINT.lit[own]! : pick(TREE_PAINT.lit, dice()));
  for (let index = 0; index < count; index++) {
    const y = 1 - (2 * (index + 0.5)) / count;
    const angle = index * 2.39996 + dice() * 0.5;
    const flat = Math.sqrt(1 - y * y);
    const lobe = 1 + 0.16 * Math.sin(angle * 3 + own) * flat;
    const depth = 1 - 0.28 * dice() ** 2;
    const spot: Vec3 = [cloud.at[0] + Math.cos(angle) * flat * cloud.wide * lobe * depth, cloud.at[1] + y * cloud.tall * (y < 0 ? 0.55 : 1) * depth, cloud.at[2] + Math.sin(angle) * flat * cloud.wide * lobe * depth];
    const normal = unitOf([Math.cos(angle) * flat, y * 1.5 + 0.15, Math.sin(angle) * flat]);
    const heading = unitOf([-Math.sin(angle) + spread(dice, 0.8), spread(dice, 0.7) - 0.3 * flat, Math.cos(angle) + spread(dice, 0.8)]);
    const isShaded = y + spread(dice, 0.55) < -0.12 || depth < 0.8;
    const colour = isShaded ? pick(TREE_PAINT.shade, dice()) : dice() < 0.05 ? pick(TREE_PAINT.spark, dice()) : lit(dice());
    const size = 0.75 + dice() * 0.6;
    const loosened = unitOf([normal[0] + spread(dice, 0.5), normal[1] + spread(dice, 0.5), normal[2] + spread(dice, 0.5)]);
    brush.dab({ at: spot, normal: loosened, along: heading, wide: TREE.dabWide * size, tall: TREE.dabTall * size, sway: 0.12 }, { colour, stuff: 'canopy', own: dice(), born: bornIn(BORN.clouds, 0.6 * flat + 0.4 * dice()) });
  }
}

export function treeChores(brush: Brush, seed: number, base: number, flora: FloraPaint): readonly Chore[] {
  const dice = diceOf(seed, 101);
  const clouds = cloudsOf(seed, base);
  const bornAt = (share: number): number => bornIn(BORN.strands, share);
  const pinks: StrandPaint = { bornAt, leaves: TREE_PAINT.strand, blossoms: TREE_PAINT.lit, stuff: 'canopy' };
  const greens: StrandPaint = { bornAt, leaves: flora.greens, blossoms: TREE_PAINT.lit, stuff: 'canopy' };
  const drape = (strand: number): void => {
    const cloud = pick(clouds.slice(1), dice());
    const angle = dice() * FULL_TURN;
    const reach = cloud.wide * (0.35 + 0.6 * dice());
    const from: Vec3 = [cloud.at[0] + Math.cos(angle) * reach, cloud.at[1] - cloud.tall * 0.2, cloud.at[2] + Math.sin(angle) * reach];
    const longest = from[1] - base - TREE.clearOfHeads;
    hangStrand(brush, from, longest * (0.3 + 0.7 * dice()), dice, strand % 3 === 0 ? pinks : greens, 0.2);
  };
  return [
    ...trunkChores(brush, base, clouds, dice),
    ...clouds.map((cloud) => () => paintCloud(brush, cloud, dice)),
    ...Array.from({ length: TREE.strands / TREE.strandsEachChore }, (_, chore) => () => Array.from({ length: TREE.strandsEachChore }, (_, strand) => drape(chore * TREE.strandsEachChore + strand)).length),
  ];
}
