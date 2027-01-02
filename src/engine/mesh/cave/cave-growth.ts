/** @central The bodies of the cave's plants and creatures, a few still meshes for each kind of plant and one for each creature, one metre tall or long. Add a kind to PLANT_KINDS or CREATURE_KINDS and give it a shape here; the shader moves and colours it. Kinds that stand in crowds have a second, coarser body in SEEN_AFAR for when they are far off. */
import { add, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { CAVE_WILD, CREATURE_KINDS, PLANT_KINDS, type CreatureKind, type FirmKind, type PlantKind } from '../../world/cave/cave-life.ts';
import { blade, flat, GROWTH_FLOATS, leaf, newGrowth, tube, turned, type Growth, type Ring } from './growth-shapes.ts';

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const share = (index: number, salt: number): number => Math.abs(Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453) % 1;
const round = (turn: number, reach: number, y: number): Vec3 => [Math.cos(turn) * reach, y, Math.sin(turn) * reach];

function bend(from: Vec3, way: Vec3, rise: number, droop: number, steps: number): Vec3[] {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const along = index / steps;
    return add(from, add(scale(way, along), [0, rise * along - droop * along * along, 0]));
  });
}

const stalk = (points: readonly Vec3[], thick: (along: number) => number, glow: (along: number) => number, loose: (along: number) => number): Ring[] =>
  points.map((at, index) => {
    const along = index / (points.length - 1);
    return { at, radius: thick(along), glow: glow(along), loose: loose(along) };
  });

type Roll = (index: number, salt: number) => number;
const astray = (turn: number, roll: number): number => turn + (roll - 0.5) * 2 * CAVE_WILD.strays * CAVE_WILD.amount;

function cushion(growth: Growth, sides: number): void {
  const tufted = (turn: number, index: number): number => (index > 2 ? 1 + 0.045 * Math.cos(8 * turn) * (index < 9 ? 1 : 0) : 1);
  const skin = [[0.17, -0.08, 0.3], [0.2, 0.07, 0.6], [0.37, 0.09, 1], [0.47, 0.14, 0.8], [0.505, 0.27, 0.28], [0.485, 0.41, 0.1], [0.4, 0.53, 0.06], [0.26, 0.585, 0.06], [0.1, 0.55, 0.12], [0, 0.51, 0.3]] as const;
  turned(growth, [0, 0, 0], skin.map(([radius, y, glow]) => ({ radius, y, glow })).filter((_, index) => sides > 12 || ![0, 3, 5, 8].includes(index)), sides, tufted);
}

function liana(growth: Growth, roll: Roll, strands: number, nodes: number, leaves: number): void {
  for (let strand = 0; strand < strands; strand++) {
    const long = strand === 0 ? 1 : 0.55 + 0.35 * roll(strand, 24);
    const [aside, turn] = [strand * 0.03, 7 * roll(strand, 25)];
    const spine = Array.from({ length: nodes + 1 }, (_, index): Vec3 => add(round(turn, aside, (long * index) / nodes), round(index * 0.9 + turn, 0.006, 0)));
    tube(growth, stalk(spine, (along) => 0.0014 - 0.0006 * along, (along) => 0.35 + 0.5 * along, (along) => along), 3, 'stem');
    for (let node = 1; node <= nodes; node++) {
      for (let tuft = 0; tuft < leaves; tuft++) {
        const back = tuft / leaves;
        const [at, along] = [add(scale(spine[node]!, 1 - back), scale(spine[node - 1]!, back)), (node - back) / nodes];
        const facing = tuft * GOLDEN + node * 1.7;
        const reach = 0.006 + 0.007 * roll(node * 5 + tuft + strand * 70, 26);
        const tip = add(at, round(facing, reach, 0.014 + 0.018 * roll(node * 3 + tuft, 27) * (1.2 - along * 0.6)));
        blade(growth, at, tip, 0.0027, round(facing + Math.PI / 2, 1, 0), [0.45, 1], along);
      }
    }
  }
}

export const FLOWER_LOOSE = 0.6;

const FROST = {
  head: [0.05, 0.56, 0.02],
  tiers: [{ petals: 8, lifts: 0.3, long: 0.44 }, { petals: 6, lifts: 1, long: 0.34 }, { petals: 5, lifts: 2.2, long: 0.25 }],
  petal: { wide: 0.17, foot: 0.1, fullest: 1.3, arch: 0.34 },
  base: { leaves: 6, long: 0.36, wide: 0.05, rises: 1.7, droops: 1.48 },
  ages: [{ opens: 0.3, long: 0.72, glow: 1, keeps: 1 }, { opens: 1, long: 1, glow: 1, keeps: 1 }, { opens: 1.9, long: 0.94, glow: 0.55, keeps: 0.72 }],
  near: { steps: 9, tiers: 3, sides: 5, stamens: 9 },
  afar: { steps: 2, tiers: 2, sides: 3, stamens: 0 },
} as const;

function frostflower(growth: Growth, roll: Roll, body: number, { steps, tiers, sides, stamens }: (typeof FROST)['near' | 'afar']): void {
  const age = FROST.ages[body % FROST.ages.length]!;
  const { petal: shape, base } = FROST;
  const head: Vec3 = [FROST.head[0], FROST.head[1], FROST.head[2]];
  const stem = bend([0, -0.1, 0], [head[0], 0, head[2]], 1.16, 0.5, sides);
  tube(growth, stalk(stem, (along) => 0.026 * (1 - along) ** 6 + 0.011 - 0.003 * along, (along) => 0.1 + 0.5 * along ** 5, (along) => along * FLOWER_LOOSE), sides, 'stem');
  for (let index = 0; index < base.leaves; index++) {
    const turn = astray(index * GOLDEN, roll(index, 31));
    const long = base.long * (0.7 + 0.6 * roll(index, 32));
    leaf(growth, bend([0, -0.01, 0], round(turn, long, 0), base.rises * long, base.droops * long, steps - 1), (along) => base.wide * Math.sin(Math.PI * (0.2 + 0.8 * along)), round(turn + Math.PI / 2, 1, 0), (along) => 0.08 + 0.2 * along ** 2, (along) => along * 0.3, 0.35);
  }
  for (const [tier, { petals, lifts, long }] of FROST.tiers.slice(0, tiers).entries()) {
    for (let petal = 0; petal < petals; petal++) {
      if (roll(petal, 50 + tier) > age.keeps) continue;
      const turn = astray((petal / petals + tier * 0.37) * 2 * Math.PI, 0.5 + 0.35 * (roll(petal, 15 + tier) - 0.5));
      const reach = long * age.long * (0.84 + 0.32 * roll(petal, 17 + tier));
      const way = scale(normalize(round(turn, 1, (lifts + 0.3 * roll(petal, 16 + tier)) / age.opens)), reach);
      const spine = Array.from({ length: steps + 1 }, (_, step): Vec3 => {
        const along = step / steps;
        return add(head, add(scale(way, along), [0, reach * shape.arch * (along * (1 - along) * 1.6 - (age.opens - 1) * along * along), 0]));
      });
      leaf(growth, spine, (along) => shape.wide * reach * Math.sin(Math.PI * (shape.foot + (1 - shape.foot) * along ** shape.fullest)), round(turn + Math.PI / 2, 1, 0), (along) => age.glow * (0.95 - 0.75 * along), () => FLOWER_LOOSE, 0.45, 'petal');
    }
  }
  turned(growth, head, [{ radius: 0, y: -0.02, glow: 1, loose: FLOWER_LOOSE }, { radius: 0.026, y: 0.012, glow: 0.8, loose: FLOWER_LOOSE }, { radius: 0, y: 0.045, glow: 1, loose: FLOWER_LOOSE }], sides + 1, () => 1, 'head');
  for (let index = 0; index < stamens; index++) {
    const out = round(index * GOLDEN, 0.02 + 0.045 * roll(index, 41), 0.085 + 0.05 * roll(index, 42));
    blade(growth, head, add(head, out), 0.0045, round(index * GOLDEN + Math.PI / 2, 1, 0), [0.5, 1.15], FLOWER_LOOSE);
  }
}

const FERN = {
  youngest: 2,
  droops: [0.95, 0.4],
  leaflet: { long: 0.27, wide: 0.115, glow: 0.36 },
  near: { fronds: 8, steps: 12, folds: 2, sides: 3 },
  afar: { fronds: 6, steps: 6, folds: 1, sides: 3 },
} as const;

function fern(growth: Growth, roll: Roll, { fronds, steps, folds, sides }: (typeof FERN)['near' | 'afar']): void {
  const { leaflet } = FERN;
  for (let frond = 0; frond < fronds; frond++) {
    const turn = astray(frond * GOLDEN, roll(frond, 12));
    const isYoung = frond < FERN.youngest;
    const reach = (isYoung ? 0.22 : 0.55) + 0.3 * roll(frond, 1);
    const side = round(turn + Math.PI / 2, 1, 0);
    const spine = isYoung ? curled(turn, 0.5 + 0.35 * roll(frond, 2), steps) : bend([0, -0.05, 0], round(turn, reach, 0), 1.25 + 0.4 * roll(frond, 2), FERN.droops[0] + FERN.droops[1] * roll(frond, 3), steps);
    tube(growth, stalk(spine, (along) => 0.013 * (1 - 0.8 * along), (along) => 0.12 + (isYoung ? 0.7 : 0.35) * along ** 3, (along) => along), sides, 'stem');
    for (let pair = 1; pair < steps; pair++) {
      const [at, along] = [spine[pair]!, pair / steps];
      const ahead = normalize(sub(spine[pair + 1]!, spine[pair - 1]!));
      const long = (isYoung ? 0.3 : 1) * (leaflet.long * Math.sin(Math.PI * (0.16 + 0.8 * along)) * (0.85 + 0.3 * roll(frond * 20 + pair, 13)) + 0.02);
      for (const hand of [-1, 1]) {
        const out = normalize(add(scale(side, hand), scale(ahead, 0.45)));
        const ribs = Array.from({ length: folds + 1 }, (_, fold): Vec3 => add(at, add(scale(out, (long * fold) / folds), [0, -0.3 * long * (fold / folds) ** 2, 0])));
        leaf(growth, ribs, (share) => leaflet.wide * long * Math.sin(Math.PI * (0.25 + 0.7 * share)), ahead, (share) => 0.07 + leaflet.glow * share ** 2 * along, () => along);
      }
    }
  }
}

function curled(turn: number, tall: number, steps: number): Vec3[] {
  const winds = 0.45;
  const spots: Vec3[] = [[0, -0.05, 0]];
  let lean = 0.15;
  for (let step = 1; step <= steps; step++) {
    const along = step / steps;
    const long = (tall / steps) * 1.7 * (1 - 0.72 * along);
    lean += along > winds ? 7.4 / steps * along : 0.02;
    spots.push(add(spots.at(-1)!, round(turn, Math.sin(lean) * long, Math.cos(lean) * long)));
  }
  return spots;
}

const REED = {
  head: [[0.005, -0.012, 0.4], [0.02, 0.006, 0.62], [0.029, 0.045, 0.72], [0.03, 0.09, 0.78], [0.021, 0.135, 0.85], [0.005, 0.165, 1], [0, 0.215, 1]],
  blades: { long: 0.5, wide: 0.021 },
  near: { stems: 7, steps: 7, sides: 5, round: 8, blades: 6, folds: 5 },
  afar: { stems: 7, steps: 3, sides: 3, round: 5, blades: 4, folds: 2 },
} as const;

function reed(growth: Growth, roll: Roll, { stems, steps, sides, round: around, blades, folds }: (typeof REED)['near' | 'afar']): void {
  for (let stem = 0; stem < stems; stem++) {
    const turn = astray(stem * GOLDEN, roll(stem, 12));
    const tall = 0.42 + 0.58 * roll(stem, 4);
    const spine = bend(round(turn, 0.1, -0.05), round(turn, 0.3 * roll(stem, 5), 0), tall * 1.12, tall * 0.1, steps);
    tube(growth, stalk(spine, (along) => 0.012 - 0.006 * along, (along) => 0.05 + 0.3 * along ** 2, (along) => along * along), sides, 'stem');
    const full = 0.55 + 0.6 * roll(stem, 6);
    turned(growth, spine.at(-1)!, REED.head.map(([radius, y, glow]) => ({ radius: radius * full, y: y * (0.6 + 0.5 * full), glow: glow * (0.55 + 0.45 * full), loose: 1 })), around, () => 1, 'head');
  }
  for (let index = 0; index < blades; index++) {
    const turn = astray(index * GOLDEN + 1, roll(index, 33));
    const long = REED.blades.long * (0.6 + 0.7 * roll(index, 34));
    leaf(growth, bend(round(turn, 0.06, -0.04), round(turn, long * 0.7, 0), long * 1.7, long * (1 + 0.6 * roll(index, 35)), folds), (along) => REED.blades.wide * (1 - along ** 3) + 0.0005, round(turn + Math.PI / 2, 1, 0), (along) => 0.06 + 0.3 * along ** 3, (along) => along * along);
  }
}

const TENDRIL = {
  bead: [[0, -1.5, 0.75], [0.62, -0.75, 0.85], [0.7, -0.1, 0.75], [0.4, 0.6, 0.6], [0.1, 1.25, 0.4]],
  near: { steps: 14, sides: 4, round: 7, rings: [0, 1, 2, 3, 4] },
  afar: { steps: 6, sides: 3, round: 4, rings: [0, 1, 4] },
} as const;

function tendril(growth: Growth, roll: Roll, { steps, sides, round: around, rings }: (typeof TENDRIL)['near' | 'afar']): void {
  for (let strand = 0; strand < 5; strand++) {
    const turn = astray(strand * GOLDEN, roll(strand, 12));
    const long = 0.45 + 0.55 * roll(strand, 6);
    const foot = round(turn, 0.05 + 0.06 * roll(strand, 7), 0);
    const at = (along: number): Vec3 => add(foot, [0.035 * Math.sin(along * 8.8 + strand), long * along - 0.03, 0.035 * Math.cos(along * 7.2 + strand)]);
    tube(growth, stalk(Array.from({ length: steps + 1 }, (_, step) => at(step / steps)), (along) => 0.008 - 0.005 * along, (along) => 0.1 + 0.35 * along, (along) => along), sides, 'stem');
    for (let bead = 0; bead < 4; bead++) {
      const along = Math.min(1, 0.4 + 0.2 * bead + 0.12 * (roll(strand * 7 + bead, 36) - 0.5));
      const size = (0.016 + 0.018 * along) * (0.6 + 0.8 * roll(strand * 7 + bead, 37));
      turned(growth, at(along), rings.map((ring) => TENDRIL.bead[ring]!).map(([radius, y, glow]) => ({ radius: radius * size, y: -y * size, glow: glow * (0.6 + 0.4 * along), loose: along })).reverse(), around, () => 1, 'head');
    }
  }
}

const GROWN_APART = 'crystal';

function lampStand(growth: Growth): void {
  const spine = Array.from({ length: 10 }, (_, index): Vec3 => {
    const along = index / 9;
    return [0.34 * Math.sin(along * 2.2) - 0.05 * along, 1.32 * Math.sin(along * 1.9) * 0.92, 0];
  });
  tube(growth, stalk(spine, (along) => 0.05 * (1.25 - along), () => 0.05, (along) => along * 0.3), 6);
  const top = spine.at(-1)!;
  turned(growth, add(top, [0, -0.36, 0]), [{ radius: 0, y: 0, glow: 1 }, { radius: 0.1, y: 0.02, glow: 1 }, { radius: 0.17, y: 0.11, glow: 1 }, { radius: 0.18, y: 0.2, glow: 0.95 }, { radius: 0.12, y: 0.31, glow: 0.6 }, { radius: 0.03, y: 0.38, glow: 0.2 }].map((bowl) => ({ ...bowl, loose: 0.3 })), 12, (turn, index) => 1 + (index === 0 ? 0 : 0.05 * Math.cos(6 * turn)));
}

function lampLeaves(growth: Growth): void {
  for (let blade = 0; blade < 7; blade++) {
    const turn = blade * GOLDEN;
    leaf(growth, bend([0, 0, 0], round(turn, 0.6, 0), 0.55, 0.5, 5), (along) => 0.09 * Math.sin(Math.PI * Math.min(0.98, 0.12 + along * 0.86)), round(turn + Math.PI / 2, 1, 0), (along) => 0.04 + 0.25 * along ** 4, (along) => along * 0.5);
  }
}

const PLANTS: Readonly<Record<Exclude<PlantKind, typeof GROWN_APART>, (growth: Growth, roll: Roll, body: number) => void>> = {
  fern: (growth, roll) => fern(growth, roll, FERN.near),
  reed: (growth, roll) => reed(growth, roll, REED.near),
  tendril: (growth, roll) => tendril(growth, roll, TENDRIL.near),
  mushroom: (growth, roll) => {
    const stool = (foot: Vec3, tall: number, wide: number): void => {
      const spine = bend(foot, round(9 * tall, 0.13 * tall, 0), tall, 0, 4);
      tube(growth, stalk(spine, (along) => 0.055 * tall * (1.35 - along), (along) => 0.08 + 0.22 * along, (along) => along * 0.25), 7);
      const top = spine.at(-1)!;
      const frill = (turn: number, index: number): number => 1 + (index > 1 && index < 5 ? 0.05 * Math.sin(5 * turn + tall * 9) : 0);
      turned(growth, top, [
        { radius: 0.02 * wide, y: -0.02, glow: 0.7, loose: 0.25 },
        { radius: 0.5 * wide, y: -0.05 * wide, glow: 1, loose: 0.25 },
        { radius: 0.93 * wide, y: -0.17 * wide, glow: 0.85, loose: 0.25 },
        { radius: wide, y: -0.15 * wide, glow: 0.6, loose: 0.25 },
        { radius: 0.86 * wide, y: 0.1 * wide, glow: 0.2, loose: 0.25 },
        { radius: 0.5 * wide, y: 0.33 * wide, glow: 0.1, loose: 0.25 },
        { radius: 0, y: 0.42 * wide, glow: 0.16, loose: 0.25 },
      ], 14, frill);
    };
    stool([0, 0, 0], 0.72 + 0.2 * roll(0, 14), 0.28 + 0.13 * roll(1, 14));
    const first = roll(2, 14) * 2 * Math.PI;
    stool(round(first, 0.32, 0), 0.32 + 0.26 * roll(3, 14), 0.14 + 0.1 * roll(4, 14));
    stool(round(first + 1.4 + 2 * roll(5, 14), 0.3, 0), 0.18 + 0.2 * roll(6, 14), 0.1 + 0.07 * roll(7, 14));
  },
  frostflower: (growth, roll, body) => frostflower(growth, roll, body, FROST.near),
  spire: (growth, roll) => {
    const bowls = Array.from({ length: 12 }, (_, index) => {
      const along = index / 11;
      return { radius: 0.125 * (1 - along) ** 1.35 * (1 + 0.2 * Math.sin(index * (1.8 + 1.4 * roll(0, 18)))) + 0.008 * (1 - along), y: along, glow: 0 };
    });
    turned(growth, [0, 0, 0], [{ radius: 0.2, y: -0.32, glow: 0 }, { radius: 0.16, y: -0.1, glow: 0 }, ...bowls], 12, (turn, index) => 1 + 0.15 * Math.sin(3 * turn + index * (0.4 + roll(1, 18))));
  },
  bracket: (growth, roll) => {
    const [spokes, rings] = [9, [0, 0.6, 0.9, 1]];
    for (let shelf = 0; shelf < 5; shelf++) {
      const reach = 0.3 + 0.55 * roll(shelf, 19) * (1 - shelf * 0.09);
      const wide = 0.62 + 0.4 * roll(shelf, 20);
      const [aside, up] = [0.5 * (roll(shelf, 21) - 0.5), (shelf - 2) * 0.21 + 0.1 * roll(shelf, 22)];
      const spot = (ring: number, spoke: number, isOver: boolean): Vec3 => {
        const turn = (spoke / spokes) * Math.PI;
        const far = rings[ring]! * reach * (1 + 0.11 * Math.sin(spoke * 1.9 + shelf * 2 + 7 * roll(shelf, 23)));
        const curl = 0.16 * reach * rings[ring]! ** 2 - (isOver ? 0 : 0.2 * reach * (1 - rings[ring]! ** 2));
        return [aside + Math.cos(turn) * far * wide, Math.sin(turn) * far, up + curl];
      };
      for (let ring = 1; ring < rings.length; ring++) {
        for (let spoke = 0; spoke < spokes; spoke++) {
          for (const isOver of [true, false]) {
            const [a, b, c, d] = [spot(ring - 1, spoke, isOver), spot(ring, spoke, isOver), spot(ring, spoke + 1, isOver), spot(ring - 1, spoke + 1, isOver)];
            const [inner, outer] = [ring - 1, ring].map((at) => (isOver ? 0.03 + 0.6 * rings[at]! ** 9 : 0.1 + 0.5 * rings[at]! ** 2)) as [number, number];
            const normal: Vec3 = normalize([0, isOver ? 0.25 : 0.35, isOver ? 1 : -1]);
            flat(growth, [a, b, c], [inner, outer, outer], [0, 0, 0], normal);
            if (ring > 1) flat(growth, [a, c, d], [inner, outer, inner], [0, 0, 0], normal);
          }
        }
      }
    }
  },
  cushion: (growth) => cushion(growth, 20),
  liana: (growth, roll) => liana(growth, roll, 3, 22, 2),
  lantern: (growth) => {
    lampStand(growth);
    lampLeaves(growth);
  },
  seat: (growth) => {
    const rough = (turn: number, index: number): number => (1 + 0.07 * Math.sin(2 * turn + index) + 0.04 * Math.sin(5 * turn + index * 2)) * (1 - 0.12 * Math.cos(2 * turn));
    turned(growth, [0, 0, 0], [{ radius: 0.62, y: -0.15, glow: 0 }, { radius: 0.66, y: 0.12, glow: 0 }, { radius: 0.61, y: 0.32, glow: 0 }, { radius: 0.55, y: 0.38, glow: 0 }], 16, rough);
    turned(growth, [0, 0, 0], [{ radius: 0.57, y: 0.36, glow: 0.1 }, { radius: 0.56, y: 0.42, glow: 0.22 }, { radius: 0.42, y: 0.45, glow: 0.3 }, { radius: 0, y: 0.45, glow: 0.3 }], 16, rough);
  },
};

export const NEWT_JOINTS = { from: 2, each: 4, spine: 11 } as const;

export const MEDUSA_BODIES = [
  { from: 0, sides: 36, lobes: 9, bell: [0, 1, 2, 3, 4, 5, 6, 7], hollow: [0, 1, 2, 3], thread: 6, arm: 9 },
  { from: 5, sides: 18, lobes: 9, bell: [0, 2, 3, 5, 6, 7], hollow: [0, 1, 3], thread: 3, arm: 5 },
  { from: 11.5, sides: 12, lobes: 0, bell: [0, 2, 4, 5, 7], hollow: [0, 1, 3], thread: 2, arm: 3 },
] as const;

function medusa(growth: Growth, { sides, lobes, bell, hollow, thread: joints, arm: folds }: (typeof MEDUSA_BODIES)[number]): void {
  const scallop = (turn: number, index: number): number => 1 + (lobes > 0 && index < 2 ? 0.03 : 0) * Math.cos(lobes * turn);
  const outside = [[0.34, -0.06, 1, 0.12], [0.375, -0.02, 0.8, 0.1], [0.385, 0.05, 0.42, 0.06], [0.36, 0.13, 0.26, 0.03], [0.3, 0.2, 0.2, 0], [0.2, 0.255, 0.2, 0], [0.09, 0.28, 0.3, 0], [0, 0.285, 0.36, 0]] as const;
  const inside = [[0.34, -0.06, 0.8, 0.12], [0.31, 0.03, 0.22, 0.06], [0.2, 0.13, 0.3, 0], [0, 0.16, 0.6, 0]] as const;
  for (const skin of [bell.map((ring) => outside[ring]), hollow.map((ring) => inside[ring])]) turned(growth, [0, 0, 0], skin.map(([radius, y, glow, loose]) => ({ radius, y, glow, loose })), sides, scallop);
  for (let thread = 0; thread < 13; thread++) {
    const turn = (thread / 13) * 2 * Math.PI;
    const long = 0.6 + 0.6 * share(thread, 11);
    tube(growth, Array.from({ length: joints + 1 }, (_, joint) => joint / joints).map((along) => ({ at: round(turn, 0.335 * (1 - 0.25 * along), -0.05 - long * along), radius: 0.0065 * (1 - 0.8 * along), glow: 0.4 + 0.5 * along, loose: 0.12 + 0.88 * along })), 3);
  }
  for (let arm = 0; arm < 5; arm++) {
    const turn = (arm / 5) * 2 * Math.PI + 0.3;
    const long = 0.5 + 0.3 * share(arm, 12);
    const spine = Array.from({ length: folds + 1 }, (_, fold) => fold / folds).map((along): Vec3 => round(turn + 0.5 * Math.sin(along * 9.9), 0.09 * (1 - 0.3 * along), 0.08 - long * along));
    leaf(growth, spine, (along) => 0.034 * (1 - along * 0.85) * (1 + 0.3 * Math.cos(along * 28)), round(turn + Math.PI / 2, 1, 0), (along) => 0.55 + 0.4 * along, (along) => 0.05 + 0.75 * along, 0.35);
  }
}

const CREATURES: Readonly<Record<CreatureKind, (growth: Growth) => void>> = {
  newt: (growth) => {
    const thick = [0.012, 0.055, 0.07, 0.05, 0.062, 0.066, 0.05, 0.032, 0.022, 0.013, 0.004];
    const body = thick.map((radius, index): Ring => ({ at: [0, 0.075 - 0.02 * (index / 10), 0.5 - index / 10], radius, glow: index > 5 ? (index - 5) / 5 : 0.12, loose: index / 10 }));
    tube(growth, body, 8);
    for (let leg = 0; leg < 4; leg++) {
      const joint = (at: number): number => NEWT_JOINTS.from + leg * NEWT_JOINTS.each + at;
      tube(growth, [{ at: [0, 0, 0], radius: 0.027, glow: 0.12, loose: joint(0) }, { at: [0, 0.1, 0], radius: 0.02, glow: 0.2, loose: joint(1) }, { at: [0, 0.2, 0], radius: 0.015, glow: 0.45, loose: joint(2) }], 6);
      for (const [turn, long] of [[-0.75, 0.045], [-0.15, 0.06], [0.4, 0.06], [1, 0.048]] as const) {
        const way: Vec3 = [Math.sin(turn), 0, Math.cos(turn)];
        tube(growth, [{ at: add(scale(way, -0.012), [0, 0.012, 0]), radius: 0.011, glow: 0.4, loose: joint(3) }, { at: add(scale(way, long * 0.7), [0, 0.009, 0]), radius: 0.007, glow: 0.45, loose: joint(3) }, { at: add(scale(way, long), [0, 0.008, 0]), radius: 0.009, glow: 0.6, loose: joint(3) }, { at: add(scale(way, long + 0.01), [0, 0.007, 0]), radius: 0.001, glow: 0.6, loose: joint(3) }], 4);
      }
    }
    for (let plume = 0; plume < 6; plume++) {
      const hand = plume % 2 ? 1 : -1;
      const row = Math.floor(plume / 2);
      const root: Vec3 = [hand * 0.045, 0.09 + row * 0.012, 0.33];
      leaf(growth, [root, add(root, [hand * 0.09, 0.035 + row * 0.03, -0.04]), add(root, [hand * 0.15, 0.03 + row * 0.055, -0.1])], (along) => 0.022 * (1 - along * 0.9), [0, 0.4, 0.9], (along) => 0.5 + 0.5 * along, () => 0.12);
    }
  },
  jelly: (growth) => medusa(growth, MEDUSA_BODIES[0]),
  moth: (growth) => {
    tube(growth, [{ at: [0, 0, 0.34], radius: 0.01, glow: 0.2, loose: 0 }, { at: [0, 0, 0.2], radius: 0.055, glow: 0.2, loose: 0 }, { at: [0, 0, -0.05], radius: 0.05, glow: 0.4, loose: 0 }, { at: [0, -0.02, -0.4], radius: 0.008, glow: 1, loose: 0 }], 6);
    for (const hand of [-1, 1]) {
      const wing = (root: Vec3, tips: readonly Vec3[]): void => {
        for (let index = 1; index < tips.length; index++) {
          const [a, b] = [tips[index - 1]!, tips[index]!];
          flat(growth, [root, a, b], [0.15, 1, 1], [0, Math.abs(a[0]), Math.abs(b[0])], [0, 1, 0]);
        }
      };
      wing([hand * 0.03, 0.02, 0.12], [[hand * 0.35, 0.02, 0.42], [hand * 0.72, 0.02, 0.4], [hand * 0.8, 0.02, 0.18], [hand * 0.55, 0.02, -0.02], [hand * 0.03, 0.02, 0]]);
      wing([hand * 0.03, 0.02, 0], [[hand * 0.52, 0.02, -0.03], [hand * 0.55, 0.02, -0.28], [hand * 0.34, 0.02, -0.52], [hand * 0.2, 0.02, -0.34], [hand * 0.03, 0.02, -0.16]]);
    }
  },
};

export interface GrowthBody {
  readonly first: number;
  readonly count: number;
}

const SEEN_AFAR: Partial<Record<PlantKind, (growth: Growth, roll: Roll, body: number) => void>> = {
  cushion: (growth) => cushion(growth, 11),
  fern: (growth, roll) => fern(growth, roll, FERN.afar),
  reed: (growth, roll) => reed(growth, roll, REED.afar),
  tendril: (growth, roll) => tendril(growth, roll, TENDRIL.afar),
  frostflower: (growth, roll, body) => frostflower(growth, roll, body, FROST.afar),
  liana: (growth, roll) => liana(growth, roll, 2, 11, 2),
};

export interface GrowthMeshes {
  readonly vertices: Float32Array<ArrayBuffer>;
  readonly plants: readonly (GrowthBody | undefined)[];
  readonly afar: readonly (GrowthBody | undefined)[];
  readonly creatures: Readonly<Record<CreatureKind, GrowthBody>>;
  readonly medusas: readonly GrowthBody[];
}

export const creatureBody = ({ creatures, medusas }: GrowthMeshes, kind: CreatureKind, metres: number): GrowthBody =>
  kind === 'jelly' ? medusas[MEDUSA_BODIES.findLastIndex(({ from }) => from === 0 || metres > from)]! : creatures[kind];

const FIRM_PARTS = { spire: PLANTS.spire, bracket: PLANTS.bracket, lantern: lampStand } as const;

export function firmGrowth(kind: FirmKind, body: number): Growth {
  const growth = newGrowth();
  FIRM_PARTS[kind](growth, (index, salt) => share(index + body * 31, salt), body);
  return growth;
}

export function caveGrowths(): GrowthMeshes {
  const all = newGrowth();
  const placed = (shape: () => void): GrowthBody => {
    const first = all.data.length / GROWTH_FLOATS;
    shape();
    return { first, count: all.data.length / GROWTH_FLOATS - first };
  };
  const bodiesOf = (shapeOf: (kind: PlantKind) => ((growth: Growth, roll: Roll, body: number) => void) | undefined): (GrowthBody | undefined)[] =>
    PLANT_KINDS.flatMap((kind) => Array.from({ length: CAVE_WILD.bodies }, (_, body) => {
      const shape = shapeOf(kind);
      return shape && placed(() => shape(all, (index, salt) => share(index + body * 31, salt), body));
    }));
  const plants = bodiesOf((kind) => (kind === GROWN_APART ? undefined : PLANTS[kind]));
  const afar = bodiesOf((kind) => SEEN_AFAR[kind]);
  const creatures = Object.fromEntries(CREATURE_KINDS.map((kind) => [kind, placed(() => CREATURES[kind](all))])) as Record<CreatureKind, GrowthBody>;
  const medusas = [creatures.jelly, ...MEDUSA_BODIES.slice(1).map((body) => placed(() => medusa(all, body)))];
  return { vertices: new Float32Array(all.data), plants, afar, creatures, medusas };
}
