/** @central The body of every kind of plant and stone in the woods, grown once at its full size and then drawn many times. Its leaves are shuffled, so the first few of them already show the whole plant: from afar a shader draws fewer and larger ones, and nothing jumps. The bodies of a kind are the lives a tree can have had (world/tree-lives.ts). The crown of an old tree is grown on a full circle; each tree bends it to the room it has. */
import { createGivingWood } from '../../mappings/swaying/index.ts';
import type { RingedLine } from '../../mappings/geometry/index.ts';
import { mappedPatiently, type Patient } from '../../math/patience.ts';
import { normalize, type Vec3 } from '../../math/vec3.ts';
import { type Dice, diceOf } from '../../world/sanctuary-plan.ts';
import { stemOf } from '../../world/plant-bending.ts';
import { livedVariant, TREE_LIVES } from '../../world/tree-lives.ts';
import { WOOD_STANCE } from '../../world/wood-stance.ts';
import { FALLEN_OAK, OLD_TREE, woodStone, type WoodStoneKind } from '../../world/woodland/index.ts';
import type { FleshyLimb } from '../forest/tree-flesh.ts';
import { type UprightBall, uprightBall } from '../measured.ts';
import { BLAZES, growBroadOak, strewLitter } from './autumn-oaks.ts';
import { GROWN_BUSHES } from './bushes.ts';
import { askedNear, createParts, LEAF_FLOATS, type Parts, SOLID_FLOATS, type WoodBark } from './parts.ts';
import { GROW, PAINTS, type PlantName } from './plants.ts';
import { fungiUp, growCrown, layLog, livedThrough, mossUp, raiseTrunk, type Trunk } from './trees.ts';
import { GROWN, picked, toned } from './valley-plants.ts';

export const WOOD_MODELS = { variants: TREE_LIVES.length, crownLeaves: 8200, mossLeaves: 2600, goldenLeaves: 16000, seed: 71 } as const;

const CANOPY = [0.075, 0.114, 0.022] as const;
const GOLD = [0.6, 0.31, 0.03] as const;
const BLOOMS = [[0.62, 0.16, 0.25], [0.85, 0.52, 0.02], [0.78, 0.71, 0.6], [0.3, 0.17, 0.52]] as const;
const GROUND: Vec3 = [0, 0, 0];

type Build = (parts: Parts, dice: Dice, variant: number) => void;

const fullCrown = (reach: number) => ({ at: [0, 0] as const, reachTo: () => reach, holds: (x: number, z: number) => Math.hypot(x, z) < reach });

const tree = (trunk: Pick<Trunk, 'tall' | 'girth'>, reach: number, leaves: number, paint: readonly [number, number, number]): Build => (parts, dice) => {
  const grown = livedThrough({ ...trunk, foot: GROUND, lean: 0, leanWay: dice() * 6, bends: 0.3 * (dice() - 0.5), own: dice() }, parts.place);
  raiseTrunk(parts, grown);
  mossUp(parts, grown, WOOD_MODELS.mossLeaves, 3.2, -0.6, dice);
  fungiUp(parts, grown, dice);
  growCrown(parts, grown, fullCrown(reach), leaves, paint, dice);
};

const STONE_PAINTS = { stone: [0.15, 0.155, 0.165], wetStone: [0.13, 0.138, 0.15], boulder: [0.15, 0.155, 0.165], stack: [0.1, 0.085, 0.065] } as const satisfies Readonly<Record<WoodStoneKind, Vec3>>;
const stone = (kind: WoodStoneKind): Build => (parts, _, variant) => parts.stone(woodStone(kind, variant), STONE_PAINTS[kind]);

const bloom: Build = (parts, dice) => {
  const paint = toned(picked(BLOOMS, dice()), 0.8 + 0.4 * dice());
  const head: Vec3 = [0.08 * (dice() - 0.5), 0.6, 0.08 * (dice() - 0.5)];
  parts.leaf({ at: GROUND, along: normalize(head), normal: [1, 0, 0], long: 0.6, wide: 0.014, paint: PAINTS.stalk, shape: 'blade', sways: 0.5 });
  Array.from({ length: 8 }, (_, petal) => petal * (Math.PI / 4)).forEach((angle) => parts.leaf({ at: head, along: normalize([Math.cos(angle), 0.35, Math.sin(angle)]), normal: normalize([-0.35 * Math.cos(angle), 1, -0.35 * Math.sin(angle)]), long: 0.13, wide: 0.08, paint, shape: 'petal', sways: 0.5 }));
};

const small = (kind: PlantName): Build => (parts, dice) => GROW[kind](parts, GROUND, 1, dice() * 6.28, dice);
const valley = (kind: string): Build => (parts, dice) => GROWN[kind]!(parts, GROUND, 1, true, dice);

const fallen: Build = (parts, dice) => layLog(parts, [-FALLEN_OAK.half, 0, 0], [FALLEN_OAK.half, 0, 0], FALLEN_OAK.girth, dice);

export const BUILDS = {
  oldTree: tree({ tall: OLD_TREE.tall, girth: 0.55 }, OLD_TREE.crown, WOOD_MODELS.crownLeaves, CANOPY),
  golden: tree({ tall: 17, girth: 1.15 }, 8.4, WOOD_MODELS.goldenLeaves, GOLD),
  ...Object.fromEntries((['conifer', 'autumn', 'red', 'green', 'pink', 'ivy'] as const).map((kind) => [kind, valley(kind)])) as Record<'conifer' | 'autumn' | 'red' | 'green' | 'pink' | 'ivy', Build>,
  ...Object.fromEntries((['amber', 'bush', 'fern', 'shadeFern', 'lupin', 'rosy', 'redbell', 'trillium', 'susan', 'broadleaf'] as const).map((kind) => [kind, small(kind)])) as Record<'amber' | 'bush' | 'fern' | 'shadeFern' | 'lupin' | 'rosy' | 'redbell' | 'trillium' | 'susan' | 'broadleaf', Build>,
  stone: stone('stone'), wetStone: stone('wetStone'), boulder: stone('boulder'), stack: stone('stack'), bloom, fallenOak: fallen,
  ...GROWN_BUSHES,
  crimsonOak: growBroadOak(BLAZES.crimson), amberOak: growBroadOak(BLAZES.amber), litter: strewLitter,
  reed: small('reed'),
} as const satisfies Readonly<Record<string, Build>>;

export type WoodKind = keyof typeof BUILDS;
const BARKS: Partial<Readonly<Record<WoodKind, WoodBark>>> = { conifer: 'scaly', autumn: 'smooth' };
export const WOOD_KINDS = Object.keys(BUILDS) as readonly WoodKind[];

export interface WoodModel {
  readonly firstLeaf: number;
  readonly leaves: number;
  readonly firstIndex: number;
  readonly indices: number;
  readonly coarseIndices: number;
  readonly bareIndices: number;
  readonly firstCorner: number;
  readonly ball: UprightBall;
  readonly tall: number;
  readonly longestLeaf: number;
}

export interface WoodModels {
  readonly leaves: Float32Array<ArrayBuffer>;
  readonly corners: Float32Array<ArrayBuffer>;
  readonly triangles: Uint32Array<ArrayBuffer>;
  readonly models: readonly WoodModel[];
}

export const modelOf = (kind: WoodKind, own: number): number => WOOD_KINDS.indexOf(kind) * WOOD_MODELS.variants + livedVariant(own);

function growModel(model: number, dice: Dice, listening: (parts: Parts) => Parts): Parts {
  const kind = WOOD_KINDS[Math.floor(model / WOOD_MODELS.variants)]!;
  const variant = model % WOOD_MODELS.variants;
  const parts = listening(createParts({ bark: BARKS[kind], place: TREE_LIVES[variant]!.place, stem: stemOf(kind) }));
  BUILDS[kind](parts, dice, variant);
  return parts;
}

export const tallOfWood = (lines: readonly Pick<RingedLine, 'rings'>[]): number => lines.reduce((tall, { rings }) => rings.reduce((most, { at }) => Math.max(most, at[1]), tall), 0);

export function limbsOfModel(model: number): readonly FleshyLimb[] {
  const limbs: FleshyLimb[] = [];
  const nothing = (): void => undefined;
  const wood = createGivingWood();
  growModel(model, diceOf(WOOD_MODELS.seed, model), (parts) => ({ ...parts, leaf: nothing, tube: nothing, stone: nothing, limb: (line, form, _, seen) => limbs.push({ line, asked: askedNear(line, parts.formOf(form), seen), gives: wood.limb(line, WOOD_STANCE[form]) }) }));
  return limbs;
}

export function shuffled(leaves: Float32Array, dice: Dice): Float32Array<ArrayBuffer> {
  const order = Array.from({ length: leaves.length / LEAF_FLOATS }, (_, index) => index);
  for (let last = order.length - 1; last > 0; last--) {
    const other = Math.floor(dice() * (last + 1));
    [order[last], order[other]] = [order[other]!, order[last]!];
  }
  const mixed = new Float32Array(leaves.length);
  order.forEach((from, to) => mixed.set(leaves.subarray(from * LEAF_FLOATS, (from + 1) * LEAF_FLOATS), to * LEAF_FLOATS));
  return mixed;
}

function joined<Data extends Float32Array | Uint32Array>(pieces: readonly Data[], empty: Data): Data {
  pieces.reduce((at, piece) => {
    empty.set(piece, at);
    return at + piece.length;
  }, 0);
  return empty;
}

const LONG_AT = 3;
const PAINT_AT = 12;

function longestOf(leaves: Float32Array): number {
  let most = 0;
  for (let at = LONG_AT; at < leaves.length; at += LEAF_FLOATS) most = Math.max(most, leaves[at]!);
  return most;
}

const lengthOf = (pieces: readonly { readonly length: number }[]): number => pieces.reduce((sum, { length }) => sum + length, 0);

export function meanPaintOf({ models, leaves }: Pick<WoodModels, 'models' | 'leaves'>, kind: WoodKind): Vec3 {
  const first = modelOf(kind, 0);
  const from = models[first]!.firstLeaf;
  const count = models.slice(first, first + WOOD_MODELS.variants).reduce((sum, model) => sum + model.leaves, 0);
  const sums: [number, number, number] = [0, 0, 0];
  for (let leaf = from; leaf < from + count; leaf++) for (const hue of [0, 1, 2] as const) sums[hue] += leaves[leaf * LEAF_FLOATS + PAINT_AT + hue]!;
  return [sums[0] / count, sums[1] / count, sums[2] / count];
}

const hearing = (lines: RingedLine[]) => (parts: Parts): Parts => ({
  ...parts,
  limb: (line, ...rest) => {
    lines.push(line);
    return parts.limb(line, ...rest);
  },
});

export function* woodModelsPatiently(): Patient<WoodModels> {
  const grown = yield* mappedPatiently(Array.from({ length: WOOD_KINDS.length * WOOD_MODELS.variants }), (_, model) => {
    const dice = diceOf(WOOD_MODELS.seed, model);
    const lines: RingedLine[] = [];
    const parts = growModel(model, dice, hearing(lines));
    return { leaves: shuffled(parts.leaves(), dice), ...parts.solids(), tall: tallOfWood(lines) };
  }, 1);
  const models = grown.reduce<WoodModel[]>((laid, { leaves, corners, triangles, coarse, bare, tall }) => {
    const last = laid.at(-1);
    const cornersBefore = laid.length ? last!.firstCorner + grown[laid.length - 1]!.corners.length / SOLID_FLOATS : 0;
    const ball = uprightBall([{ data: leaves, floats: LEAF_FLOATS, longAt: LONG_AT }, { data: corners, floats: SOLID_FLOATS }]);
    return [...laid, { firstLeaf: last ? last.firstLeaf + last.leaves : 0, leaves: leaves.length / LEAF_FLOATS, firstIndex: last ? last.firstIndex + last.indices + last.coarseIndices : 0, indices: triangles.length, coarseIndices: coarse.length, bareIndices: bare, firstCorner: cornersBefore, ball, longestLeaf: longestOf(leaves), tall: tall || 2 * ball.height }];
  }, []);
  return {
    leaves: joined(grown.map(({ leaves }) => leaves), new Float32Array(lengthOf(grown.map(({ leaves }) => leaves)))),
    corners: joined(grown.map(({ corners }) => corners), new Float32Array(lengthOf(grown.map(({ corners }) => corners)))),
    triangles: joined(grown.flatMap(({ triangles, coarse }) => [triangles, coarse]), new Uint32Array(lengthOf(grown.flatMap(({ triangles, coarse }) => [triangles, coarse])))),
    models,
  };
}
