/** @central The bodies of the cave's plants and creatures, one still mesh for each kind, one metre tall or long. Add a kind to PLANT_KINDS or CREATURE_KINDS and give it a shape here; the shader moves and colours it. */
import { add, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { CREATURE_KINDS, PLANT_KINDS, type CreatureKind, type PlantKind } from '../../world/cave/cave-life.ts';
import { flat, GROWTH_FLOATS, leaf, needle, newGrowth, tube, turned, type Growth, type Ring } from './growth-shapes.ts';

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

const PLANTS: Readonly<Record<PlantKind, (growth: Growth) => void>> = {
  fern: (growth) => {
    for (let frond = 0; frond < 8; frond++) {
      const turn = frond * GOLDEN;
      const reach = 0.55 + 0.3 * share(frond, 1);
      const spine = bend([0, 0, 0], round(turn, reach, 0), 1.25 + 0.4 * share(frond, 2), 0.95 + 0.4 * share(frond, 3), 9);
      const side = round(turn + Math.PI / 2, 1, 0);
      tube(growth, stalk(spine, (along) => 0.013 * (1 - 0.8 * along), (along) => 0.15 + 0.85 * along ** 3, (along) => along), 3);
      for (let pair = 1; pair < 9; pair++) {
        const [at, along] = [spine[pair]!, pair / 9];
        for (const hand of [-1, 1]) {
          const out = normalize(add(scale(side, hand), round(turn, 0.5, -0.12)));
          const long = 0.25 * Math.sin(Math.PI * Math.min(1, along + 0.12)) + 0.02;
          leaf(growth, [at, add(at, scale(out, long * 0.5)), add(at, scale(out, long))], (at2) => 0.035 * (1 - at2 * 0.95), round(turn, 1, 0), (at2) => 0.06 + 0.5 * at2 * at2 * along, () => along);
        }
      }
    }
  },
  reed: (growth) => {
    for (let stem = 0; stem < 7; stem++) {
      const turn = stem * GOLDEN;
      const tall = 0.55 + 0.45 * share(stem, 4);
      const spine = bend(round(turn, 0.1, 0), round(turn, 0.16 * share(stem, 5), 0), tall, 0, 5);
      tube(growth, stalk(spine, (along) => 0.013 - 0.005 * along, (along) => 0.05 + 0.3 * along, (along) => along * along), 4);
      const top = spine.at(-1)!;
      turned(growth, top, [{ radius: 0.004, y: -0.01, glow: 0.6, loose: 1 }, { radius: 0.03, y: 0.03, glow: 1, loose: 1 }, { radius: 0.034, y: 0.07, glow: 1, loose: 1 }, { radius: 0.016, y: 0.12, glow: 1, loose: 1 }, { radius: 0, y: 0.16, glow: 0.8, loose: 1 }], 6);
    }
  },
  tendril: (growth) => {
    for (let strand = 0; strand < 5; strand++) {
      const turn = strand * GOLDEN;
      const long = 0.45 + 0.55 * share(strand, 6);
      const foot = round(turn, 0.05 + 0.06 * share(strand, 7), 0);
      const spine = Array.from({ length: 9 }, (_, index): Vec3 => add(foot, [0.03 * Math.sin(index * 1.1 + strand), (long * index) / 8, 0.03 * Math.cos(index * 0.9 + strand)]));
      tube(growth, stalk(spine, (along) => 0.009 - 0.005 * along, (along) => 0.12 + 0.5 * along, (along) => along), 3);
      for (const bead of [4, 6, 8]) {
        const [size, at] = [0.011 + 0.004 * bead * 0.6, spine[bead]!];
        turned(growth, at, [{ radius: 0, y: size, glow: 1, loose: bead / 8 }, { radius: size * 0.7, y: 0, glow: 1, loose: bead / 8 }, { radius: 0, y: -size, glow: 1, loose: bead / 8 }].reverse(), 5);
      }
    }
  },
  mushroom: (growth) => {
    const stool = (foot: Vec3, tall: number, wide: number): void => {
      const spine = bend(foot, [0.05 * tall, 0, 0.03 * tall], tall, 0, 4);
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
    stool([0, 0, 0], 0.84, 0.36);
    stool([0.3, 0, 0.12], 0.42, 0.19);
    stool([-0.17, 0, 0.27], 0.26, 0.13);
  },
  crystal: (growth) => {
    needle(growth, [0, -0.05, 0], [0.06, 1, 0.04], 1, 0.1, 6, [0.12, 0.75]);
    for (let spike = 0; spike < 8; spike++) {
      const [turn, lean] = [spike * GOLDEN, 0.35 + 0.5 * share(spike, 8)];
      const long = 0.28 + 0.42 * share(spike, 9);
      needle(growth, round(turn, 0.05, -0.05), round(turn, lean, 1), long, 0.035 + 0.045 * share(spike, 10), 6, [0.1, 0.85]);
    }
  },
  frostflower: (growth) => {
    tube(growth, stalk(bend([0, -0.04, 0], [0.04, 0, 0.02], 0.6, 0, 3), (along) => 0.022 - 0.008 * along, () => 0.12, (along) => along * 0.5), 5);
    const heart: Vec3 = [0.04, 0.56, 0.02];
    for (const [petals, tilt, long] of [[9, 0.35, 0.42], [7, 0.9, 0.34], [5, 1.9, 0.24]] as const) {
      for (let petal = 0; petal < petals; petal++) {
        const turn = (petal / petals) * 2 * Math.PI + tilt * 2;
        const way = normalize(round(turn, 1, tilt));
        leaf(growth, [heart, add(heart, scale(way, long * 0.45)), add(heart, scale(way, long))], (along) => 0.055 * Math.sin(Math.PI * Math.min(0.98, along * 0.8 + 0.16)), round(turn + Math.PI / 2, 1, 0), (along) => 0.95 - 0.75 * along, () => 0.6, 0.45);
      }
    }
    turned(growth, heart, [{ radius: 0, y: -0.02, glow: 1 }, { radius: 0.035, y: 0.02, glow: 1 }, { radius: 0, y: 0.06, glow: 1 }], 6);
  },
  spire: (growth) => {
    const bowls = Array.from({ length: 10 }, (_, index) => {
      const along = index / 9;
      return { radius: 0.19 * (1 - along) ** 1.35 * (1 + 0.16 * Math.sin(index * 2.4)) + 0.008 * (1 - along), y: along, glow: 0 };
    });
    turned(growth, [0, 0, 0], [{ radius: 0.27, y: -0.12, glow: 0 }, ...bowls], 9, (turn, index) => 1 + 0.12 * Math.sin(3 * turn + index * 0.7));
  },
  lantern: (growth) => {
    const spine = Array.from({ length: 10 }, (_, index): Vec3 => {
      const along = index / 9;
      return [0.34 * Math.sin(along * 2.2) - 0.05 * along, 1.32 * Math.sin(along * 1.9) * 0.92, 0];
    });
    tube(growth, stalk(spine, (along) => 0.05 * (1.25 - along), () => 0.05, (along) => along * 0.3), 6);
    const top = spine.at(-1)!;
    turned(growth, add(top, [0, -0.36, 0]), [{ radius: 0, y: 0, glow: 1 }, { radius: 0.1, y: 0.02, glow: 1 }, { radius: 0.17, y: 0.11, glow: 1 }, { radius: 0.18, y: 0.2, glow: 0.95 }, { radius: 0.12, y: 0.31, glow: 0.6 }, { radius: 0.03, y: 0.38, glow: 0.2 }].map((bowl) => ({ ...bowl, loose: 0.3 })), 12, (turn, index) => 1 + (index === 0 ? 0 : 0.05 * Math.cos(6 * turn)));
    for (let blade = 0; blade < 7; blade++) {
      const turn = blade * GOLDEN;
      leaf(growth, bend([0, 0, 0], round(turn, 0.6, 0), 0.55, 0.5, 5), (along) => 0.09 * Math.sin(Math.PI * Math.min(0.98, 0.12 + along * 0.86)), round(turn + Math.PI / 2, 1, 0), (along) => 0.04 + 0.25 * along ** 4, (along) => along * 0.5);
    }
  },
  seat: (growth) => {
    const rough = (turn: number, index: number): number => (1 + 0.07 * Math.sin(2 * turn + index) + 0.04 * Math.sin(5 * turn + index * 2)) * (1 - 0.12 * Math.cos(2 * turn));
    turned(growth, [0, 0, 0], [{ radius: 0.62, y: -0.15, glow: 0 }, { radius: 0.66, y: 0.12, glow: 0 }, { radius: 0.61, y: 0.32, glow: 0 }, { radius: 0.55, y: 0.38, glow: 0 }], 16, rough);
    turned(growth, [0, 0, 0], [{ radius: 0.57, y: 0.36, glow: 0.1 }, { radius: 0.56, y: 0.42, glow: 0.22 }, { radius: 0.42, y: 0.45, glow: 0.3 }, { radius: 0, y: 0.45, glow: 0.3 }], 16, rough);
  },
};

const CREATURES: Readonly<Record<CreatureKind, (growth: Growth) => void>> = {
  newt: (growth) => {
    const thick = [0.012, 0.055, 0.07, 0.05, 0.062, 0.066, 0.05, 0.032, 0.022, 0.013, 0.004];
    const body = thick.map((radius, index): Ring => ({ at: [0, 0.075 - 0.02 * (index / 10), 0.5 - index / 10], radius, glow: index > 5 ? (index - 5) / 5 : 0.12, loose: index / 10 }));
    tube(growth, body, 8);
    for (const [z, reach] of [[0.24, 0.17], [-0.06, 0.16]] as const) {
      for (const hand of [-1, 1]) {
        const hip: Vec3 = [hand * 0.04, 0.06, z];
        const knee: Vec3 = [hand * reach * 0.7, 0.085, z + 0.03];
        const foot: Vec3 = [hand * reach, 0.006, z + 0.05];
        tube(growth, [{ at: hip, radius: 0.022, glow: 0.12, loose: 0.3 }, { at: knee, radius: 0.016, glow: 0.2, loose: 0.3 }, { at: foot, radius: 0.012, glow: 0.7, loose: 0.3 }], 5);
      }
    }
    for (let plume = 0; plume < 6; plume++) {
      const hand = plume % 2 ? 1 : -1;
      const row = Math.floor(plume / 2);
      const root: Vec3 = [hand * 0.045, 0.09 + row * 0.012, 0.33];
      leaf(growth, [root, add(root, [hand * 0.09, 0.035 + row * 0.03, -0.04]), add(root, [hand * 0.15, 0.03 + row * 0.055, -0.1])], (along) => 0.022 * (1 - along * 0.9), [0, 0.4, 0.9], (along) => 0.5 + 0.5 * along, () => 0.12);
    }
  },
  jelly: (growth) => {
    const scallop = (turn: number, index: number): number => 1 + (index === 0 ? 0.08 : 0.02) * Math.cos(8 * turn);
    turned(growth, [0, 0, 0], [{ radius: 0.36, y: -0.05, glow: 1, loose: 0.1 }, { radius: 0.38, y: 0.02, glow: 0.75, loose: 0.08 }, { radius: 0.34, y: 0.13, glow: 0.4, loose: 0.05 }, { radius: 0.22, y: 0.23, glow: 0.3, loose: 0 }, { radius: 0, y: 0.28, glow: 0.45, loose: 0 }], 16, scallop);
    turned(growth, [0, 0, 0], [{ radius: 0, y: 0.04, glow: 1 }, { radius: 0.1, y: 0.09, glow: 1 }, { radius: 0, y: 0.17, glow: 1 }], 7);
    for (let arm = 0; arm < 10; arm++) {
      const turn = (arm / 10) * 2 * Math.PI;
      const long = 0.55 + 0.5 * share(arm, 11);
      const reach = arm % 2 ? 0.33 : 0.12;
      const spine = Array.from({ length: 7 }, (_, index): Vec3 => round(turn, reach * (1 - 0.35 * (index / 6)), -0.03 - (long * index) / 6));
      leaf(growth, spine, (along) => (arm % 2 ? 0.008 : 0.028) * (1 - along * 0.85), round(turn + Math.PI / 2, 1, 0), (along) => 0.35 + 0.65 * along, (along) => 0.15 + 0.85 * along, 0.1);
    }
  },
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

export interface GrowthMeshes {
  readonly vertices: Float32Array<ArrayBuffer>;
  readonly plants: Readonly<Record<PlantKind, { readonly first: number; readonly count: number }>>;
  readonly creatures: Readonly<Record<CreatureKind, { readonly first: number; readonly count: number }>>;
}

export function caveGrowths(): GrowthMeshes {
  const all = newGrowth();
  const placed = <Kind extends string>(kinds: readonly Kind[], shapes: Readonly<Record<Kind, (growth: Growth) => void>>): Record<Kind, { first: number; count: number }> =>
    Object.fromEntries(kinds.map((kind) => {
      const first = all.data.length / GROWTH_FLOATS;
      shapes[kind](all);
      return [kind, { first, count: all.data.length / GROWTH_FLOATS - first }];
    })) as Record<Kind, { first: number; count: number }>;
  const [plants, creatures] = [placed(PLANT_KINDS, PLANTS), placed(CREATURE_KINDS, CREATURES)];
  return { vertices: new Float32Array(all.data), plants, creatures };
}
