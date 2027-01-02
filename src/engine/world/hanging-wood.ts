/** @central The green of the sandstone pillars: small crooked trees that hold on to every shelf and head wide enough for their roots. Each pillar is one plot of the forest, so its trees are drawn, sway and cast shade like any other tree of the meadow. None grows where it would reach into a stairway or a bridge. HANGING holds how many there are and how small they stay. */
import { hash3 } from './noise.ts';
import { apartIn, type BiomeRules } from './placement-rules.ts';
import { FOREST, type PlantedTree, type Plot, type TreeKind } from './forest.ts';
import { length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { placeOn, type Rock, type Rocks } from './rocks.ts';
import type { RockModel } from './rock-shapes.ts';
import type { RockSkin } from './rock-skin.ts';
import { FULL_TURN } from './turns.ts';
import { handedDown, PLACELESS } from '../mappings/places/index.ts';
import { lifeAt } from './tree-lives.ts';
import type { EntersWay } from './walkways.ts';

const ON_THE_ROCK = handedDown(PLACELESS, { steep: 0.7, shaded: -0.5, rich: -0.4, damp: -0.2, aged: 0.3 });

export const HANGING = {
  tries: { pillar: 90, bluff: 130 },
  most: { pillar: 15, bluff: 22 },
  apart: 1.5,
  lowest: 0.24,
  lowestCrack: 7.4,
  shelf: 0.32,
  steepestShelf: 1.7,
  smallest: 0.26,
  largest: 0.62,
  headGrows: 1.4,
  sinks: 0.12,
  headSinks: 0.55,
  looksFarther: 2.2,
} as const;

export const HANGING_WOOD: BiomeRules = {
  borders: [],
  elements: { 'hung tree': { room: { stem: HANGING.apart / 2, spread: HANGING.apart / 2, from: 0, to: 1 }, suits: [] } },
};

const HUNG_TREE = { kind: 'hung tree', size: 1 } as const;
const hungApart = apartIn(HANGING_WOOD)(HUNG_TREE, HUNG_TREE);

type Hung = keyof typeof HANGING.most;
const GROWS: readonly TreeKind[] = ['umbrella', 'umbrella', 'crown', 'sapling', 'umbrella', 'crown'];
const SALT = 270;
const isHung = (kind: string): kind is Hung => kind in HANGING.most;

interface Shelf {
  readonly at: Vec3;
  readonly ring: number;
  readonly angle: number;
  readonly inward: number;
  readonly isHead: boolean;
}

function shelvesOf({ rings, segments, out, rise, top }: RockModel): readonly Shelf[] {
  const shelves: Shelf[] = [];
  for (let segment = 0; segment < segments; segment += 1) {
    const angle = (segment / segments) * FULL_TURN;
    for (let ring = 0; ring + 1 < rings; ring++) {
      const [outer, inner] = [out[ring * segments + segment]!, out[(ring + 1) * segments + segment]!];
      const [low, high] = [rise[ring * segments + segment]!, rise[(ring + 1) * segments + segment]!];
      if (outer - inner < HANGING.shelf || Math.abs(high - low) > (outer - inner) * HANGING.steepestShelf || low < top * HANGING.lowest) continue;
      const isHead = ring + 3 >= rings;
      if (isHead && inner <= 0.01) {
        shelves.push({ at: [Math.cos(angle) * outer * 0.55, low + (high - low) * 0.45, Math.sin(angle) * outer * 0.55], ring: ring + 0.45, angle, inward: 0, isHead });
        continue;
      }
      const middle = (outer + inner) / 2;
      shelves.push({ at: [Math.cos(angle) * middle, (low + high) / 2, Math.sin(angle) * middle], ring: ring + 0.5, angle, inward: 0, isHead: low > top * 0.8 });
    }
  }
  return [...shelves, ...shelves, ...cracksOf({ segments, out, rise }, rings - 8, 1)];
}

function cracksOf({ segments, out, rise }: Pick<RockModel, 'segments' | 'out' | 'rise'>, below: number, headroom: number): readonly Shelf[] {
  const cracks: Shelf[] = [];
  for (let segment = 0; segment < segments; segment += 2) {
    const angle = (segment / segments) * FULL_TURN;
    for (let ring = 3; ring < below; ring++) {
      const [reach, height] = [out[ring * segments + segment]!, rise[ring * segments + segment]!];
      const above = rise[(ring + headroom) * segments + segment]!;
      if (height > HANGING.lowestCrack && above > height + 0.6 * headroom) cracks.push({ at: [Math.cos(angle) * (reach - 0.1), height, Math.sin(angle) * (reach - 0.1)], ring, angle, inward: 0.1, isHead: false });
    }
  }
  return cracks;
}

function woodOn(rock: Rock, skin: RockSkin, shelves: readonly Shelf[], kind: Hung, entersWay: EntersWay): Plot | undefined {
  const name = Math.round(rock.own * 0xffffff);
  const roll = (index: number, which: number): number => (hash3(name, index, which, SALT) >>> 8) / 0x1000000;
  const trees: PlantedTree[] = [];
  const chosen: Vec3[] = [];
  for (let index = 0; index < HANGING.tries[kind] && trees.length < HANGING.most[kind] && shelves.length > 0; index++) {
    const shelf = shelves[Math.floor(roll(index, 0) * shelves.length)]!;
    if (chosen.some((other) => Math.hypot(other[0] - shelf.at[0], other[1] - shelf.at[1], other[2] - shelf.at[2]) * rock.size < hungApart)) continue;
    chosen.push(shelf.at);
    const [out, rise] = skin.seatAt(shelf.ring, shelf.angle);
    const foot = placeOn(rock, [Math.cos(shelf.angle) * (out - shelf.inward), rise - (shelf.isHead ? HANGING.headSinks : HANGING.sinks), Math.sin(shelf.angle) * (out - shelf.inward)]);
    const turn = roll(index, 1) * FULL_TURN;
    const tree: PlantedTree = {
      kind: GROWS[Math.floor(roll(index, 2) * GROWS.length)]!,
      variant: lifeAt(ON_THE_ROCK, (life) => roll(index, 7 + life)),
      foot,
      up: normalize(foot),
      ahead: normalize([0, 1, 2].map((axis) => rock.ahead[axis]! * Math.cos(turn) + rock.aside[axis]! * Math.sin(turn)) as unknown as Vec3),
      size: (HANGING.smallest + (HANGING.largest - HANGING.smallest) * roll(index, 4)) * (shelf.isHead ? HANGING.headGrows : 1),
      wide: 1 + FOREST.widens * (roll(index, 5) * 2 - 1),
      own: roll(index, 6),
      lies: [0, 0],
    };
    if (!entersWay(tree)) trees.push(tree);
  }
  if (trees.length === 0) return undefined;
  const heights = trees.map(({ foot }) => length(foot));
  const [bottom, top] = [Math.min(...heights), Math.max(...heights)];
  return { middle: rock.up, centre: scale(rock.up, (bottom + top) / 2), top, reach: (top - bottom) / 2 + rock.reach + 4, trees, looksFarther: HANGING.looksFarther };
}

export function hangingWoods({ all, models, skins }: Pick<Rocks, 'all' | 'models' | 'skins'>, entersWay: EntersWay = () => false): readonly Plot[] {
  const shelves = new Map(models.flatMap((model, index) => (isHung(model.kind) ? [[index, shelvesOf(model)] as const] : [])));
  return all.flatMap((rock) => {
    const wood = isHung(rock.kind) ? woodOn(rock, skins[rock.model]!, shelves.get(rock.model)!, rock.kind, entersWay) : undefined;
    return wood ? [wood] : [];
  });
}
