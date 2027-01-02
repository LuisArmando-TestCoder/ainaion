/** @central One tree model, from seed to triangles. `growTree` decides everything about a tree once: its wood, where each spray of leaves, strand, fern and tuft of moss sits, and how dark its crown is. `treeMesh` then lays it for one band of distance. A farther band takes the first part of the same lists and makes each piece larger, so the crown keeps its outline and its cover while its triangles fall; how finely its wood is laid follows from the forms it wears and the width of a pixel in that band (layered geometry), never from a number of sides. What hangs high over the foot of the tree is never as near as the foot is, and is laid for how near it can come. Only the closest band has twigs under its leaves and bent blades for them, and `treeMeshPatiently` lays it in small pieces. TREE_DETAIL holds how much each band keeps. */
import type { Vec3 } from '../../math/vec3.ts';
import { FOREST_PAINT, GREENERY_PAINT } from '../../world/forest-paint.ts';
import { createLimbFamily, type LimbAsked, type LimbFamily, pixelFrom, type SeenBetween } from '../../mappings/geometry/index.ts';
import { createGivingWood, type GivingWood } from '../../mappings/swaying/index.ts';
import { hurried, type Patient } from '../../math/patience.ts';
import { BANDS, FOREST, TREE_KINDS, type Band, type TreeKind } from '../../world/forest.ts';
import { TREE_LIVES } from '../../world/tree-lives.ts';
import { diceOf, type Dice } from '../../world/sanctuary-plan.ts';
import { FULL_TURN } from '../../world/turns.ts';
import { unitOf } from '../sanctuary/brush.ts';
import { GROWTH_RULES } from '../sanctuary/growth-rules.ts';
import { at, pick, plus, spread, UP } from '../sanctuary/polar.ts';
import { type Holder, twigsTo } from './tree-twigs.ts';
import { crownShade, type Openness } from './crown-shade.ts';
import { bentLeaves, fern, GREEN_SHAPES, leaf, mossBlade, ribbon, rosette } from './greenery.ts';
import { createTreeBrush, paintOfColour, type TreeBrush, type TreeCoat, type TreeMesh } from './tree-brush.ts';
import { GREENERY, GREENERY_HEARS, rolled, type GreeneryRecipe, type Rolled } from './tree-recipes.ts';
import { skeletonOf, type Clump } from './tree-skeleton.ts';
import { degrees } from '../curve.ts';
import { askedOf, type LaidFor, layJoints, layTube, layTwig, skinAt, tubeOf, type Skin, type Tube } from './tree-wood.ts';

export interface BandDetail {
  readonly sprigs: number;
  readonly leavesEach: number;
  readonly leafScale: number;
  readonly wood: { readonly thickerThan: number; readonly mostTurn: number; readonly around: number; readonly along: number };
  readonly twigs: number;
  readonly leavesBend: boolean;
  readonly hanging: number;
  readonly ribbonsEach: number;
  readonly ribbonLevels: number;
  readonly ribbonScale: number;
  readonly streamerLeafMetres: number;
  readonly tufts: number;
  readonly plants: number;
  readonly fernFronds: number;
  readonly fernStations: number;
  readonly creepers: number;
  readonly creeperScale: number;
}

export const TREE_DETAIL = {
  close: { sprigs: 1, leavesEach: 6, leafScale: 1, wood: { thickerThan: 0, mostTurn: 7, around: 64, along: 150 }, twigs: 1, leavesBend: true, hanging: 1, ribbonsEach: 5, ribbonLevels: 6, ribbonScale: 1, streamerLeafMetres: 0.13, tufts: 1, plants: 1, fernFronds: 9, fernStations: 6, creepers: 1, creeperScale: 1 },
  near: { sprigs: 1, leavesEach: 6, leafScale: 1, wood: { thickerThan: 0.018, mostTurn: 12, around: 20, along: 36 }, twigs: 0, leavesBend: false, hanging: 1, ribbonsEach: 5, ribbonLevels: 6, ribbonScale: 1, streamerLeafMetres: 0.13, tufts: 1, plants: 1, fernFronds: 9, fernStations: 6, creepers: 1, creeperScale: 1 },
  middle: { sprigs: 0.46, leavesEach: 3, leafScale: 2, wood: { thickerThan: 0.06, mostTurn: 26, around: 8, along: 22 }, twigs: 0, leavesBend: false, hanging: 0.8, ribbonsEach: 2, ribbonLevels: 3, ribbonScale: 2.6, streamerLeafMetres: 0, tufts: 0, plants: 1, fernFronds: 5, fernStations: 2, creepers: 0.4, creeperScale: 1.7 },
  far: { sprigs: 0.34, leavesEach: 1, leafScale: 3.7, wood: { thickerThan: 0.09, mostTurn: 50, around: 5, along: 8 }, twigs: 0, leavesBend: false, hanging: 0.45, ribbonsEach: 1, ribbonLevels: 2, ribbonScale: 6, streamerLeafMetres: 0, tufts: 0, plants: 0, fernFronds: 0, fernStations: 0, creepers: 0, creeperScale: 0 },
  speck: { sprigs: 0.035, leavesEach: 1, leafScale: 10, wood: { thickerThan: 0.26, mostTurn: 180, around: 3, along: 1 }, twigs: 0, leavesBend: false, hanging: 0, ribbonsEach: 0, ribbonLevels: 0, ribbonScale: 0, streamerLeafMetres: 0, tufts: 0, plants: 0, fernFronds: 0, fernStations: 0, creepers: 0, creeperScale: 0 },
} as const satisfies Record<Band, BandDetail>;

export const TREE_GREEN = {
  headroom: 2.3,
  strandLong: [0.7, 3.4],
  strandWide: 0.055,
  streamerLong: [1.6, 4.4],
  streamerWide: 0.24,
  streamerLeaf: 0.17,
  tuftTall: [0.035, 0.1],
  fernLong: [0.32, 0.62],
  rosetteLong: [0.2, 0.42],
  creeperLeaf: 0.12,
  creeperRuns: 7,
  bloomShare: 0.06,
  bloomSize: 0.11,
  holdsPlants: 0.075,
} as const;

interface Sprig {
  readonly at: Vec3;
  readonly outward: Vec3;
  readonly turn: number;
  readonly size: number;
  readonly own: number;
  readonly paint: Vec3;
}

interface Hanging {
  readonly from: Vec3;
  readonly long: number;
  readonly turn: number;
  readonly own: number;
  readonly paint: Vec3;
}

interface Perch {
  readonly skin: Skin;
  readonly roll: number;
  readonly own: number;
}

export interface GrownTree {
  readonly family: LimbFamily;
  readonly seed: number;
  readonly greenery: Rolled<GreeneryRecipe>;
  readonly tubes: readonly Tube[];
  readonly holders: readonly Holder[];
  readonly sprigs: readonly Sprig[];
  readonly strands: readonly Hanging[];
  readonly streamers: readonly Hanging[];
  readonly tufts: readonly Perch[];
  readonly ferns: readonly Perch[];
  readonly rosettes: readonly Perch[];
  readonly creepers: readonly Perch[];
  readonly openAt: Openness;
  readonly givesAt: GivingWood['near'];
}

export const CLOSE_LAID = { from: 2.5, eye: 1.7, pieces: 90 } as const;

const nearestTo = (band: Band) => ([, height]: Vec3): number => Math.max(BANDS[band].from, Math.min(BANDS[band].until, Math.hypot(CLOSE_LAID.from, Math.max(0, height - CLOSE_LAID.eye))));
const seenIn = (band: Band) => (spot: Vec3): SeenBetween => ({ first: pixelFrom(nearestTo(band)(spot)), last: pixelFrom(BANDS[band].until) });

const laidIn = (band: Band): LaidFor => {
  const { mostTurn, around, along } = TREE_DETAIL[band].wood;
  return { seen: seenIn(band), mostTurn: degrees(mostTurn), most: { around, along } };
};
export const closestAsked = (tube: Tube): LimbAsked => askedOf(tube, laidIn('close'));

const listOf = <T>(length: number, itemAt: (index: number) => T): readonly T[] => Array.from({ length: Math.max(0, Math.floor(length)) }, (_, index) => itemAt(index));
const between = ([low, high]: readonly [number, number], roll: number): number => low + (high - low) * roll;
const firstOf = <T>(list: readonly T[], share: number): readonly T[] => list.slice(0, Math.ceil(list.length * share));

function weightedPick<T>(items: readonly T[], weightOf: (item: T) => number): (roll: number) => T {
  const reached = items.reduce<number[]>((totals, item) => [...totals, (totals[totals.length - 1] ?? 0) + weightOf(item)], []);
  const whole = reached[reached.length - 1] ?? 0;
  return (roll) => items[Math.max(0, reached.findIndex((total) => total >= roll * whole))]!;
}

function onClump(clump: Clump, height: number, dice: Dice): { readonly at: Vec3; readonly outward: Vec3 } {
  const angle = dice() * FULL_TURN;
  const flat = Math.sqrt(Math.max(0, 1 - height * height));
  const lobes = 1 + 0.2 * Math.sin(angle * 3 + clump.at[0] * 7) * flat;
  const depth = (1 - 0.42 * dice() ** 1.8) * lobes;
  return {
    at: [clump.at[0] + Math.cos(angle) * flat * clump.wide * depth, clump.at[1] + height * clump.tall * (height < 0 ? 0.6 : 1) * depth, clump.at[2] + Math.sin(angle) * flat * clump.wide * depth],
    outward: unitOf([Math.cos(angle) * flat, height * 1.3 + 0.2, Math.sin(angle) * flat]),
  };
}

function hangingFrom(clumps: readonly Clump[], count: number, long: readonly [number, number], paints: readonly Vec3[], rim: number, dice: Dice): readonly Hanging[] {
  const clumpFor = weightedPick(clumps, (clump) => clump.wide);
  return listOf(count, (): Hanging => {
    const from = onClump(clumpFor(dice()), -rim + spread(dice, 0.3), dice).at;
    return { from, long: Math.max(0.3, Math.min(from[1] - TREE_GREEN.headroom, between(long, dice() ** 1.3))), turn: dice() * FULL_TURN, own: dice(), paint: pick(paints, dice()) };
  }).filter(({ from }) => from[1] > TREE_GREEN.headroom);
}

function underTrunks(tubes: readonly Tube[], count: number, paints: readonly Vec3[], dice: Dice): readonly Hanging[] {
  if (tubes.length === 0) return [];
  return listOf(count, (): Hanging => {
    const { at: from } = skinAt(pick(tubes, dice()), 0.3 + 0.7 * dice(), dice() * FULL_TURN);
    return { from, long: Math.min(from[1] - TREE_GREEN.headroom, between(TREE_GREEN.strandLong, dice() ** 2)), turn: dice() * FULL_TURN, own: dice(), paint: pick(paints, dice()) };
  }).filter(({ long }) => long > 0.3);
}

function perches(tubes: readonly Tube[], count: number, suits: (skin: Skin, roll: number) => boolean, dice: Dice): readonly Perch[] {
  if (tubes.length === 0) return [];
  const tubeFor = weightedPick(tubes, ({ rings }) => rings[rings.length - 1]!.along * rings[0]!.girth);
  return listOf(count, (): Perch => ({ skin: skinAt(tubeFor(dice()), 0.04 + 0.94 * dice(), dice() * FULL_TURN), roll: dice(), own: dice() })).filter(({ skin, roll }) => suits(skin, roll));
}

function creepersOn(trunks: readonly Tube[], count: number, dice: Dice): readonly Perch[] {
  const runs = listOf(TREE_GREEN.creeperRuns, () => ({ tube: pick(trunks, dice()), turn: dice() * FULL_TURN, winds: spread(dice, 3.4), until: 0.4 + 0.6 * dice() }));
  return listOf(count, (): Perch => {
    const run = pick(runs, dice());
    const share = 0.06 + dice() * run.until * 0.94;
    return { skin: skinAt(run.tube, share, run.turn + run.winds * share + spread(dice, 0.35)), roll: dice(), own: dice() };
  });
}

export interface GrownWood {
  readonly family: LimbFamily;
  readonly trunks: readonly Tube[];
  readonly boughs: readonly Tube[];
  readonly roots: readonly Tube[];
  readonly clumps: readonly Clump[];
  readonly givesAt: GivingWood['near'];
}

const saltOf = (kind: TreeKind, variant: number): number => 200 + TREE_KINDS.indexOf(kind) * FOREST.variants + variant;

export function growWood(kind: TreeKind, variant: number, seed: number): GrownWood {
  const { place } = TREE_LIVES[variant]!;
  const salt = saltOf(kind, variant);
  const { trunks, boughs, roots, clumps } = skeletonOf(kind, diceOf(seed, salt), place);
  const dice = diceOf(seed + 977, salt);
  const wood = createGivingWood();
  const family = createLimbFamily();
  const grownOn = (limbs: typeof trunks): readonly Tube[] => limbs.map(({ nodes, form }) => tubeOf(wood, nodes, form, dice(), family, place));
  return { trunks: grownOn(trunks), boughs: grownOn(boughs), roots: grownOn(roots), family, clumps, givesAt: wood.near };
}

export function growTree(kind: TreeKind, variant: number, seed: number): GrownTree {
  const salt = saltOf(kind, variant);
  const stream = (part: number): Dice => diceOf(seed + part * 977, salt);
  const [leafDice, hangDice, plantDice] = [stream(2), stream(3), stream(4)];
  const { trunks: trunkTubes, boughs: boughTubes, roots: rootTubes, family, clumps, givesAt } = growWood(kind, variant, seed);
  const fresh = rolled(GREENERY[kind], leafDice, GREENERY_HEARS, TREE_LIVES[variant]!.place);
  const greenery = { ...fresh, mossy: Math.min(1, fresh.mossy) };
  const leaves = FOREST_PAINT[kind].leaves.map(paintOfColour);
  const pale = GREENERY_PAINT.strand.map(paintOfColour);
  const clumpFor = weightedPick(clumps, (clump) => clump.wide * clump.wide);
  const sprigs = listOf(greenery.sprigs, (): Sprig => ({ ...onClump(clumpFor(leafDice()), 1 - 2 * leafDice() ** 0.86, leafDice), turn: leafDice() * FULL_TURN, size: 0.72 + 0.56 * leafDice(), own: leafDice(), paint: pick(leaves, leafDice()) }));
  const streamers = hangingFrom(clumps, greenery.streamers, TREE_GREEN.streamerLong, leaves, 0.1, hangDice);
  const strands = [...hangingFrom(clumps, greenery.strands * 0.6, TREE_GREEN.strandLong, pale, 0.45, hangDice), ...underTrunks(trunkTubes, greenery.strands * 0.7, pale, hangDice)];
  const sturdy = [...trunkTubes, ...boughTubes.filter((tube) => tube.rings[0]!.girth > TREE_GREEN.holdsPlants)];
  const isHeld = ({ normal }: Skin): boolean => normal[1] > 0.25;
  const leafWeight = 6 * greenery.leafLong ** 2 * greenery.leafSlim * 0.5;
  return {
    family,
    seed: seed * 31 + salt,
    greenery,
    tubes: [...trunkTubes, ...rootTubes, ...boughTubes],
    holders: boughTubes.flatMap(({ rings }) => rings),
    sprigs,
    streamers,
    strands,
    tufts: perches([...sturdy, ...rootTubes], greenery.tufts * 1.8, ({ normal, at: spot }, roll) => spot[1] > -0.1 && roll < 0.35 + normal[1], plantDice),
    ferns: perches(sturdy, greenery.ferns * 3, isHeld, plantDice).slice(0, Math.floor(greenery.ferns)),
    rosettes: perches(sturdy, greenery.rosettes * 3, isHeld, plantDice).slice(0, Math.floor(greenery.rosettes)),
    creepers: creepersOn(trunkTubes, greenery.creepers, plantDice),
    givesAt,
    openAt: crownShade([...sprigs.map(({ at: spot }) => ({ at: spot, weight: leafWeight })), ...streamers.flatMap(({ from, long }) => listOf(long * 3, (step) => ({ at: plus(from, UP, -step / 3), weight: 0.03 })))]),
  };
}

type LayLeaf = typeof leaf;

function laySprig(brush: TreeBrush, sprig: Sprig, { greenery, openAt }: GrownTree, detail: BandDetail, layLeaf: LayLeaf): void {
  const coat: TreeCoat = { matter: 'leaf', paint: sprig.paint, own: sprig.own, open: openAt(sprig.at) };
  const [long, side] = [greenery.leafLong * sprig.size * detail.leafScale, unitOf([-sprig.outward[2] + 0.01, 0.1, sprig.outward[0]])];
  const over = unitOf([sprig.outward[1] * side[2] - sprig.outward[2] * side[1], sprig.outward[2] * side[0] - sprig.outward[0] * side[2], sprig.outward[0] * side[1] - sprig.outward[1] * side[0]]);
  for (let index = 0; index < detail.leavesEach; index++) {
    const turn = sprig.turn + index * GROWTH_RULES.goldenAngle;
    const opens = detail.leavesEach === 1 ? 1.6 : 0.55 + 0.9 * (index / detail.leavesEach);
    const heading = unitOf(plus(plus(plus(plus([0, 0, 0], sprig.outward, 0.75), side, Math.cos(turn) * opens), over, Math.sin(turn) * opens), UP, -greenery.droops));
    const from = detail.leavesEach === 1 ? plus([0, 0, 0], heading, -long * 0.45) : plus([0, 0, 0], heading, long * 0.12);
    layLeaf(brush, { root: sprig.at, from, heading, outward: sprig.outward, long, slim: greenery.leafSlim * (detail.leavesEach === 1 ? 1.5 : 1), swing: 0 }, { ...coat, own: (sprig.own + index * 0.137) % 1 });
  }
}

function layRibbons(brush: TreeBrush, { from, long, turn, own, paint }: Hanging, matter: 'strand' | 'leaf', wide: number, detail: BandDetail, openAt: Openness): void {
  listOf(detail.ribbonsEach, (index) => {
    const share = 1 - 0.17 * index;
    const aside = at(index * wide * 0.9, turn * 3 + index * 2.1, 0);
    ribbon(brush, { root: plus(from, aside), long: long * share, wide: wide * detail.ribbonScale * (0.8 + 0.4 * own), turn: turn + index * 1.05, levels: detail.ribbonLevels, drifts: 0.05 }, { matter, paint, own: (own + index * 0.3) % 1, open: openAt(plus(from, UP, -long * 0.4)) });
  });
}

function layStreamer(brush: TreeBrush, streamer: Hanging, { greenery, openAt }: GrownTree, stride: number, dice: Dice, layLeaf: LayLeaf): void {
  const coat: TreeCoat = { matter: 'leaf', paint: streamer.paint, own: streamer.own, open: openAt(plus(streamer.from, UP, -streamer.long * 0.4)) };
  listOf(streamer.long / stride, (step) => {
    const down = (step + 0.5) * stride;
    const turn = streamer.turn + step * GROWTH_RULES.goldenAngle;
    const outward: Vec3 = [Math.cos(turn), 0.15, Math.sin(turn)];
    const long = TREE_GREEN.streamerLeaf * (1.25 - 0.5 * (down / streamer.long)) * (0.8 + 0.4 * dice());
    layLeaf(brush, { root: streamer.from, from: [Math.sin(down * 1.7 + streamer.turn) * 0.05, -down, Math.cos(down * 1.4) * 0.05], heading: unitOf([outward[0] * 0.55, -1, outward[2] * 0.55]), outward, long, slim: greenery.leafSlim, swing: Math.min(1, down / GREEN_SHAPES.swingsFully) }, { ...coat, own: (streamer.own + step * 0.071) % 1 });
  });
}

function layPlants(brush: TreeBrush, tree: GrownTree, detail: BandDetail, dice: Dice): void {
  const { openAt } = tree;
  const greens = { fern: GREENERY_PAINT.fern.map(paintOfColour), rosette: GREENERY_PAINT.rosette.map(paintOfColour), tuft: GREENERY_PAINT.tuft.map(paintOfColour), bloom: GREENERY_PAINT.bloom.map(paintOfColour) };
  for (const { skin, roll, own } of firstOf(tree.tufts, detail.tufts)) mossBlade(brush, skin.at, skin.normal, between(TREE_GREEN.tuftTall, roll), dice, { matter: 'moss', paint: pick(greens.tuft, own), own, open: openAt(skin.at) });
  for (const { skin, roll, own } of firstOf(tree.ferns, detail.plants)) fern(brush, skin.at, skin.normal, between(TREE_GREEN.fernLong, roll), detail.fernFronds, detail.fernStations, dice, { matter: 'frond', paint: pick(greens.fern, own), own, open: openAt(skin.at) });
  for (const { skin, roll, own } of firstOf(tree.rosettes, detail.plants)) {
    rosette(brush, skin.at, skin.normal, between(TREE_GREEN.rosetteLong, roll), GREEN_SHAPES.rosetteLeaves, dice, (heart) => ({ matter: heart > 0.7 ? 'bloom' : 'frond', paint: heart > 0.7 ? greens.rosette[own > 0.5 ? 1 : 2]! : greens.rosette[0]!, own: (own + heart) % 1, open: openAt(skin.at) }));
  }
  for (const { skin, roll, own } of firstOf(tree.creepers, detail.creepers)) {
    const isBloom = roll < TREE_GREEN.bloomShare;
    const across = unitOf([skin.normal[1] * skin.grain[2] - skin.normal[2] * skin.grain[1], skin.normal[2] * skin.grain[0] - skin.normal[0] * skin.grain[2], skin.normal[0] * skin.grain[1] - skin.normal[1] * skin.grain[0]]);
    const coat: TreeCoat = { matter: isBloom ? 'bloom' : 'leaf', paint: isBloom ? pick(greens.bloom, own) : pick(greens.fern, own), own, open: openAt(skin.at) };
    listOf(isBloom ? 3 : 1, (petal) => {
      const turn = own * FULL_TURN + (petal * FULL_TURN) / 3;
      const heading = unitOf(plus(plus(plus([0, 0, 0], skin.grain, Math.cos(turn)), across, Math.sin(turn)), skin.normal, isBloom ? 0.4 : 0.22));
      leaf(brush, { root: skin.at, from: plus([0, 0, 0], skin.normal, 0.02), heading, outward: skin.normal, long: (isBloom ? TREE_GREEN.bloomSize : TREE_GREEN.creeperLeaf * (0.7 + 0.8 * roll)) * detail.creeperScale, slim: 0.85, swing: 0 }, coat);
    });
  }
}

export function* treeMeshPatiently(tree: GrownTree, band: Band): Patient<TreeMesh> {
  const detail: BandDetail = TREE_DETAIL[band];
  const { thickerThan } = detail.wood;
  const laidFor = laidIn(band);
  const layLeaf = detail.leavesBend ? bentLeaves((spot) => laidFor.seen(spot).first) : leaf;
  const brush = createTreeBrush(tree.givesAt);
  const dice = diceOf(tree.seed, 250);
  for (const [index, tube] of tree.tubes.entries()) {
    if (tube.rings[0]!.girth <= thickerThan) continue;
    layTube(brush, tree.tubes, index, laidFor, { mossy: tree.greenery.mossy, openAt: tree.openAt });
    yield;
  }
  layJoints(brush, tree.tubes, yield* tree.family.joints(laidFor.seen, laidFor.most), { mossy: tree.greenery.mossy, openAt: tree.openAt });
  yield;
  if (detail.twigs > 0) {
    const twigs = yield* twigsTo(tree.sprigs.map(({ at: spot }) => spot), tree.holders);
    for (const [index, twig] of twigs.entries()) {
      layTwig(brush, twig, (index * 0.618) % 1, tree.openAt(twig.to), laidFor.seen(twig.to).first, tree.givesAt);
      if (index % CLOSE_LAID.pieces === 0) yield;
    }
  }
  for (const [index, sprig] of firstOf(tree.sprigs, detail.sprigs).entries()) {
    laySprig(brush, sprig, tree, detail, layLeaf);
    if (index % CLOSE_LAID.pieces === 0) yield;
  }
  for (const strand of firstOf(tree.strands, detail.hanging)) layRibbons(brush, strand, 'strand', TREE_GREEN.strandWide, detail, tree.openAt);
  yield;
  for (const [index, streamer] of firstOf(tree.streamers, detail.hanging).entries()) {
    if (detail.streamerLeafMetres > 0) layStreamer(brush, streamer, tree, detail.streamerLeafMetres, dice, layLeaf);
    else layRibbons(brush, streamer, 'leaf', TREE_GREEN.streamerWide, detail, tree.openAt);
    if (index % CLOSE_LAID.pieces === 0) yield;
  }
  layPlants(brush, tree, detail, dice);
  yield;
  return brush.finished();
}

export const treeMesh = (tree: GrownTree, band: Band): TreeMesh => hurried(treeMeshPatiently(tree, band));
