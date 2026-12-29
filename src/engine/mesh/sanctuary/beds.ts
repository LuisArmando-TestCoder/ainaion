/** @central What grows in the beds of a sanctuary, thicker and greener than outside: tall grass, ferns, round bushes and flowers, all laid as strokes, with every bush and fern on ground of its own (SANCTUARY_BEDS); and the resting places of the embers that the tree leaves over the open floor. */
import type { Vec3 } from '../../math/vec3.ts';
import type { FloraPaint } from '../../world/sanctuary-paint.ts';
import { diceOf, floorAt, growsAt, isOpenFloor, levelAt, rampartOf, SANCTUARY, type Dice, type SanctuaryPlan } from '../../world/sanctuary-plan.ts';
import { apartIn } from '../../world/placement-rules.ts';
import { SANCTUARY_BEDS, type BedPlant } from '../../world/sanctuary-beds.ts';
import { createSpacing, type PlantRoom } from '../../world/plant-spacing.ts';
import { FULL_TURN } from '../../world/turns.ts';
import { unitOf, type Brush, type Strokes } from './brush.ts';
import { at, outward, pick, plus, spread, UP } from './polar.ts';
import type { Chore } from './stone.ts';
import { blossom } from './vines.ts';

export const BEDS = {
  plantsPerSquareMetre: 3.6,
  hallPlantsPerSquareMetre: 1.1,
  triesEachChore: 250,
  embersPerSquareMetre: 0.2,
  embersAbove: [0.25, 1.9],
  embersClear: 0.35,
  shares: [['grass', 0.52], ['flowers', 0.27], ['fern', 0.12], ['bush', 0.09]],
} as const;

type BedRoom = PlantRoom & { readonly plant: BedPlant };
type Grow = (brush: Strokes, root: Vec3, dice: Dice, flora: FloraPaint) => void;

const UNSEEN: Strokes = { dab: () => undefined };

const leaning = (dice: Dice, by: number): Vec3 => unitOf([spread(dice, by), 1, spread(dice, by)]);

const GROW: Readonly<Record<BedPlant, Grow>> = {
  grass: (brush, root, dice, { greens }) => {
    for (let blade = 0; blade < 4; blade++) {
      const heading = leaning(dice, 0.45);
      const tall = 0.45 + dice() * 0.5;
      const turn = dice() * FULL_TURN;
      brush.dab({ at: plus(plus(root, [spread(dice, 0.2), 0, spread(dice, 0.2)]), heading, tall * 0.48), normal: unitOf([Math.cos(turn), 0.7, Math.sin(turn)]), along: heading, wide: 0.095, tall, sway: 0.16 }, { colour: pick(greens, dice()), stuff: 'plant', own: dice() });
    }
  },
  flowers: (brush, root, dice, { greens, flowers }) => {
    const colour = pick(flowers, dice());
    for (let stem = 0; stem < 3; stem++) {
      const heading = leaning(dice, 0.3);
      const tall = 0.35 + dice() * 0.5;
      const foot = plus(root, [spread(dice, 0.28), 0, spread(dice, 0.28)]);
      const turn = dice() * FULL_TURN;
      const facing = unitOf([Math.cos(turn) * 0.8, 1, Math.sin(turn) * 0.8]);
      brush.dab({ at: plus(foot, heading, tall * 0.48), normal: unitOf([Math.cos(turn), 0.5, Math.sin(turn)]), along: heading, wide: 0.05, tall, sway: 0.14 }, { colour: greens[1]!, stuff: 'plant', own: dice() });
      blossom(brush, plus(foot, heading, tall), facing, 0.15 + dice() * 0.12, colour, 'plant', dice, 0.16);
    }
  },
  fern: (brush, root, dice, { greens }) => {
    const fronds = 7;
    const first = dice() * FULL_TURN;
    for (let frond = 0; frond < fronds; frond++) {
      const angle = first + (frond / fronds) * FULL_TURN;
      const long = 0.5 + dice() * 0.35;
      for (let part = 1; part <= 4; part++) {
        const share = part / 4;
        const spot: Vec3 = [root[0] + Math.cos(angle) * long * share, root[1] + 0.62 * Math.sin(share * 2.3), root[2] + Math.sin(angle) * long * share];
        const heading = unitOf([Math.cos(angle), 1.3 - 2.3 * share, Math.sin(angle)]);
        brush.dab({ at: spot, normal: unitOf([-Math.cos(angle) * 0.5, 1, -Math.sin(angle) * 0.5]), along: heading, wide: 0.3 * (1.15 - 0.8 * share), tall: 0.32, sway: 0.1 }, { colour: pick(greens, dice()), stuff: 'plant', own: dice() });
      }
    }
  },
  bush: (brush, root, dice, { greens, flowers }) => {
    const [wide, tall] = [0.55 + dice() * 0.45, 0.5 + dice() * 0.45];
    const colour = pick(flowers, dice());
    const leaves = Math.round(60 * wide);
    for (let leaf = 0; leaf < leaves; leaf++) {
      const y = 1 - (1.25 * (leaf + 0.5)) / leaves;
      const angle = leaf * 2.39996;
      const flat = Math.sqrt(Math.max(0, 1 - y * y));
      const normal = unitOf([Math.cos(angle) * flat, y + 0.25, Math.sin(angle) * flat]);
      const spot: Vec3 = [root[0] + Math.cos(angle) * flat * wide, root[1] + tall * (0.25 + 0.75 * y), root[2] + Math.sin(angle) * flat * wide];
      const heading = unitOf([spread(dice, 1), spread(dice, 1), spread(dice, 1)]);
      if (dice() < 0.13) blossom(brush, plus(spot, normal, 0.05), normal, 0.17, colour, 'plant', dice, 0.06);
      brush.dab({ at: spot, normal, along: heading, wide: 0.2, tall: 0.32, sway: 0.06 }, { colour: y < 0.1 ? greens[1]! : pick(greens, dice()), stuff: 'plant', own: dice() });
    }
  },
};

function plantAt(roll: number): BedPlant {
  let passed = 0;
  for (const [plant, share] of BEDS.shares) {
    passed += share;
    if (roll < passed) return plant;
  }
  return 'grass';
}

export function emberChore(brush: Brush, plan: SanctuaryPlan): Chore {
  return () => {
    const dice = diceOf(plan.seed, 150);
    const reach = rampartOf(plan).radius;
    const tries = Math.round(Math.PI * reach ** 2 * BEDS.embersPerSquareMetre);
    for (let index = 0; index < tries; index++) {
      const [radius, angle] = [reach * Math.sqrt(dice()), dice() * FULL_TURN];
      const spot = at(radius, angle, levelAt(plan, radius, angle) + BEDS.embersAbove[0] + dice() * (BEDS.embersAbove[1] - BEDS.embersAbove[0]));
      if (isOpenFloor(plan, radius, angle, BEDS.embersClear)) brush.dab({ at: spot, normal: UP, along: outward(angle), wide: 0.1, tall: 0.1 }, { colour: [1, 1, 1], stuff: 'ember', own: dice() });
    }
  };
}

export interface SownPlant {
  readonly plant: BedPlant;
  readonly root: Vec3;
}

const bedsApart = apartIn(SANCTUARY_BEDS);
const betweenPlants = (a: BedRoom, b: BedRoom): number => bedsApart({ kind: a.plant, size: 1 }, { kind: b.plant, size: 1 });
const roomIn = (plant: BedPlant): BedRoom => ({ plant, ...SANCTUARY_BEDS.elements[plant]!.room });

function bedsOf(brush: Strokes, plan: SanctuaryPlan, flora: FloraPaint, onSown: (sown: SownPlant) => void = () => undefined): readonly Chore[] {
  const dice = diceOf(plan.seed, 120);
  const spacing = createSpacing<BedRoom>({ between: betweenPlants, widestGap: 0 });
  const heart = SANCTUARY.heartRadius ** 2;
  const heartTries = Math.round(Math.PI * heart * BEDS.plantsPerSquareMetre);
  const hallTries = Math.round(Math.PI * (rampartOf(plan).radius ** 2 - heart) * BEDS.hallPlantsPerSquareMetre);
  const plantOne = (from: number, to: number): void => {
    const radius = Math.sqrt(from + (to - from) * dice());
    const angle = dice() * FULL_TURN;
    const plant = plantAt(dice());
    if (!growsAt(plan, radius, angle, plant === 'bush' ? 0.6 : 0.14)) return;
    const root = at(radius, angle, floorAt(plan, radius));
    const isRooted = spacing.claims(root, roomIn(plant));
    GROW[plant](isRooted ? brush : UNSEEN, root, dice, flora);
    if (isRooted) onSown({ plant, root });
  };
  const sown = (tries: number, from: number, to: number): readonly Chore[] =>
    Array.from({ length: Math.ceil(tries / BEDS.triesEachChore) }, () => () => {
      for (let index = 0; index < BEDS.triesEachChore; index++) plantOne(from, to);
    });
  return [...sown(heartTries, 0, heart), ...sown(hallTries, heart, rampartOf(plan).radius ** 2)];
}

export const bedChores = (brush: Brush, plan: SanctuaryPlan, flora: FloraPaint): readonly Chore[] => bedsOf(brush, plan, flora);

export function sownBeds(plan: SanctuaryPlan, flora: FloraPaint): readonly SownPlant[] {
  const beds: SownPlant[] = [];
  bedsOf(UNSEEN, plan, flora, (sown) => beds.push(sown)).forEach((chore) => chore());
  return beds;
}
