/** @central Measures the gap between what is drawn and what is touched: points all over the skin of every limb of every kind and life of tree, at the sizes that stand in the woods, against the body that hands and feet meet, and the same for every face of every kind of rock. Nobody may feel bark farther than `MATCHES.within` from where it is seen. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isWithin, type LayeredBody } from '../src/engine/mappings/collision/index.ts';
import { layLimb } from '../src/engine/mappings/geometry/index.ts';
import { add, cross, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { swayedBy } from '../src/engine/mappings/swaying/index.ts';
import { blownWood, TREE_FLESH, woodBodies, woodBody } from '../src/engine/mesh/forest/tree-flesh.ts';
import { limbsOfModel, modelOf, WOOD_KINDS, WOOD_MODELS, type WoodKind } from '../src/engine/mesh/woodland/models.ts';
import { standingOf, standingTree, WOOD_FLESH } from '../src/engine/mesh/woodland/wood-flesh.ts';
import { breezeFelt, CALM_AIR, type FeltAir } from '../src/engine/world/breeze.ts';
import { createStoneHide } from '../src/engine/physics/climbing/stone.ts';
import { aheadOf, drawnIn, type WoodPlant } from '../src/engine/world/woodland/index.ts';
import { ROCK_SURFACE, rockSurfacePatiently } from '../src/engine/mesh/rock-surface.ts';
import { rockModels } from '../src/engine/world/rock-shapes.ts';
import { rockSkin } from '../src/engine/world/rock-skin.ts';
import { CROWN_ROOM } from '../src/engine/world/woodland/crown-room.ts';

const MATCHES = { within: 0.01, each: 7, foot: 400, steps: [0.001, 0.0025, 0.005, 0.01, 0.02, 0.05] } as const;
const SEED = 7;
const STONE = { each: 13, steep: 0.5, leastFace: 1e-5, foldsInto: 0.025, aboveGround: 0.05 } as const;
const UP = normalize([0.3, 0.9, 0.2]);
const SIZES: readonly (readonly [size: number, wide: number])[] = [[0.3, 0.25], [1, 1], [1.1, 1.3]];

const plantOf = (kind: WoodKind, life: number, [size, wide]: readonly [number, number], crown?: readonly number[]): WoodPlant => ({ wood: 'golden valley', kind, size, wide, full: 1, up: UP, foot: scale(UP, MATCHES.foot), own: (life + 0.5) / WOOD_MODELS.variants, ...(crown && { crown }) });

function drawnAt(plant: WoodPlant, skin: Vec3): Vec3 {
  const { foot, size, wide, crown } = plant;
  const [x, y, z] = crown ? drawnIn(crown, skin) : skin;
  const ahead = aheadOf(plant);
  return add(foot, add(scale(UP, y * size), scale(add(scale(ahead, x), scale(cross(UP, ahead), z)), wide)));
}

const ROUND: readonly Vec3[] = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): Vec3 => [x, y, z]))).filter((way) => way.some(Boolean)).map(normalize);

function gapAt(body: LayeredBody, at: Vec3): number {
  const isInside = isWithin(body, at);
  return MATCHES.steps.find((metres) => ROUND.some((way) => isWithin(body, add(at, scale(way, metres))) !== isInside)) ?? Infinity;
}

interface Gap {
  readonly seen: number;
  readonly farthest: number;
}

const WINDS: readonly FeltAir[] = [CALM_AIR, ...[3, 11, 40].map((speed, index): FeltAir => ({ over: () => scale(normalize([1, -0.3, 0.4]), speed), seconds: () => 40 + index * 1.7 }))];

function gapOf(plant: WoodPlant, air?: FeltAir): Gap {
  const limbs = limbsOfModel(modelOf(plant.kind as WoodKind, plant.own)).filter(({ line }) => line.stout > TREE_FLESH.holdsFrom);
  let [seen, farthest] = [0, 0];
  for (const limb of limbs) {
    const { line, asked, gives } = limb;
    if (air && gives(1) <= 0) continue;
    const standing = standingOf(plant, 18);
    const breeze = air && breezeFelt({ ...standing, calmly: standing.ahead }, air)();
    const body = air ? blownWood(woodBodies([limb]), standing, air) : standingTree(plant, woodBody([limb]));
    const { rings, around, offsets } = layLimb(line, asked);
    for (let corner = around; corner < (rings.length - 1) * around; corner += MATCHES.each) {
      const heart = rings[Math.floor(corner / around)]!.at;
      const skin = add(heart, [offsets[corner * 3]!, offsets[corner * 3 + 1]!, offsets[corner * 3 + 2]!]);
      if (skin[1] < 0) continue;
      const rest = drawnAt(plant, skin);
      const metres = gapAt(body, breeze ? add(rest, swayedBy(sub(rest, plant.foot), gives(rings[Math.floor(corner / around)]!.along / line.metres) * standing.givesBy, breeze)) : rest);
      seen++;
      farthest = Math.max(farthest, metres);
    }
  }
  return { seen, farthest };
}

for (const kind of WOOD_FLESH.grows) test(`the bark of ${kind} is felt where it is seen, in every life and size`, () => {
  assert.ok(WOOD_KINDS.includes(kind));
  for (let life = 0; life < WOOD_MODELS.variants; life++) for (const sizes of SIZES) for (const crown of kind === 'oldTree' ? [undefined, Array.from({ length: CROWN_ROOM.sectors }, () => 2.6)] : [undefined]) {
    const { seen, farthest } = gapOf(plantOf(kind, life, sizes, crown));
    assert.ok(seen >= 30, `${kind} ${life}: ${seen} points`);
    assert.ok(farthest <= MATCHES.within, `${kind} ${life} at size ${sizes.join()}${crown ? ' with its crown drawn in' : ''}: ${farthest} m`);
  }
});

test('a bough is felt where the wind has carried it, in still air and in a storm', () => {
  for (const kind of WOOD_FLESH.grows.filter((each) => each !== 'conifer')) for (const air of WINDS) for (const sizes of [SIZES[0]!, SIZES[2]!]) {
    const { seen, farthest } = gapOf(plantOf(kind, 2, sizes), air);
    assert.ok(seen >= 30, `${kind}: ${seen} points`);
    assert.ok(farthest <= MATCHES.within, `${kind} at size ${sizes.join()} in a wind of ${length(air.over(UP))}: ${farthest} m`);
  }
});

test('a hand that holds a bough goes where the wind carries the bough', () => {
  const plant = plantOf('oldTree', 2, SIZES[1]!);
  const limb = limbsOfModel(modelOf('oldTree', plant.own)).reduce((loosest, one) => (one.line.stout > TREE_FLESH.holdsFrom && one.gives(1) > loosest.gives(1) ? one : loosest));
  let seconds = 40;
  const bough = blownWood(woodBodies([limb]), standingOf(plant, 18), { over: () => [9, 0, 2], seconds: () => seconds });
  const ground = { under: () => ({ radius: 0 }), isSolid: (at: Vec3) => isWithin(bough, at), wood: { isPost: () => false, holds: (at: Vec3) => isWithin(bough, at), carries: bough.carries } };
  const { rings } = limb.line;
  const heart = drawnAt(plant, rings[Math.floor(rings.length * 0.7)]!.at);
  const held = createStoneHide(ground).nearest(add(heart, scale(normalize([heart[1], -heart[0], 0]), 0.6)), 1.5, [], normalize([-heart[1], heart[0], 0]));
  assert.ok(held);
  const palmOff = Math.max(MATCHES.within, gapAt(bough, held.at));
  assert.ok(palmOff <= 0.02, `${palmOff} m`);
  let travelled = 0;
  for (let step = 0; step < 40; step++) {
    seconds += 0.1;
    const at: Vec3 = held.contact.nowOn([]).at;
    travelled = Math.max(travelled, length(sub(at, held.at)));
    assert.ok(gapAt(bough, at) <= palmOff, `${gapAt(bough, at)} m off the bark after ${step + 1} steps`);
  }
  assert.ok(travelled > 0.05, `the bough moved ${travelled} m`);
});

for (const model of rockModels(SEED).filter(({ variant }) => variant === 1)) test(`the stone of a ${model.kind} is felt where it is seen, under its ledges too`, () => {
  const { levels: [nearest], body } = rockSkin(model, SEED);
  const { vertices, triangles } = hurried(rockSurfacePatiently(nearest!, undefined));
  const placed = new DataView(vertices);
  const cornerAt = (corner: number): Vec3 => [0, 1, 2].map((axis) => placed.getFloat32(triangles[corner]! * ROCK_SURFACE.bytes + ROCK_SURFACE.at + axis * 4, true)) as unknown as Vec3;
  const misses: number[] = [];
  let seen = 0;
  for (let corner = 0; corner < triangles.length; corner += 3 * STONE.each) {
    const [one, other, third] = [cornerAt(corner), cornerAt(corner + 1), cornerAt(corner + 2)];
    const face = cross(sub(other, one), sub(third, one));
    if (length(face) < STONE.leastFace) continue;
    const middle = scale(add(add(one, other), third), 1 / 3);
    if (middle[1] < STONE.aboveGround) continue;
    const out = scale(face, MATCHES.within / length(face));
    const isCliff = Math.abs(face[1]) < STONE.steep * length(face);
    seen++;
    if (gapAt(body, middle) > MATCHES.within || (isCliff && (!isWithin(body, sub(middle, out)) || isWithin(body, add(middle, out))))) misses.push(corner);
  }
  assert.ok(seen > 200);
  assert.ok(misses.length <= seen * STONE.foldsInto, `${misses.length} of ${seen} faces`);
});
