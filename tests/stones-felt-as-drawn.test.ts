/** @central The stones of a built wall are felt where they are drawn: a centimetre over every sampled face of a laid stone is open, a centimetre under it is solid. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/patience.ts';
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { CARVINGS, turnedWith } from '../src/engine/mesh/carvings.ts';
import { courtMasses, guardianPlaces } from '../src/engine/mesh/temple-courts.ts';
import { createTempleFlesh } from '../src/engine/mesh/temple-flesh.ts';
import { templeStones } from '../src/engine/mesh/temple-stones.ts';
import { buildPlanet, templeOn, templeTopAt } from '../src/engine/world/index.ts';
import { createRoadFlesh, masonryMesh, roadPiece, stretchesOf } from '../src/engine/mesh/bridges/index.ts';
import { WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { type Cell, indexedWallPatiently, LAID_WORDS, laidMesh, type WallFaces } from '../src/engine/mesh/laid-cells.ts';
import { createFeltWalls, sanctuaryModel } from '../src/engine/mesh/index.ts';
import { isWithin, meshBody } from '../src/engine/mappings/collision/index.ts';
import { laidFelt } from '../src/engine/mesh/laid-felt.ts';
import { layingHere } from './support/laid-here.ts';
import { createSanctuaryFlesh } from '../src/engine/mesh/sanctuary/sanctuary-flesh.ts';
import { fromSanctuary, radiusOnSanctuary, sanctuariesOf, toSanctuary } from '../src/engine/world/sanctuary-site.ts';
import { stoneFills } from '../src/engine/world/sanctuary-plan.ts';
import { bridgeGround, type BuiltFrame, isMasonry } from '../src/engine/world/bridges/index.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const FELT = { strays: 0.01, skin: 0.002, rising: 0.4, level: 0.9, cells: 14, faces: 12, leastFace: 2e-4, facesOut: 0.5, carved: 151, inFolds: 0.05, missed: 0.03 } as const;

const worldOf = ({ foot, ahead, up, aside }: BuiltFrame, [x, y, z]: Vec3): Vec3 => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));

const inFrame = (frame: BuiltFrame) => (local: Vec3): Vec3 => worldOf(frame, local);

interface DrawnFace {
  readonly middle: Vec3;
  readonly out: Vec3;
}

function facesOf(wall: ReturnType<typeof indexed>, cell: Cell): readonly DrawnFace[] {
  const { words, corners } = laidMesh(wall, cell, cell.kind === 'bossed' ? 'rough' : 'cut');
  const metres = new Float32Array(words.buffer);
  const bytes = new Int8Array(words.buffer);
  const outOf = (corner: number): Vec3 => normalize([0, 1, 2].map((byte) => bytes[(corner * LAID_WORDS + 6) * 4 + byte]!) as unknown as Vec3);
  const cornerAt = (corner: number): Vec3 => [metres[corner * LAID_WORDS]!, metres[corner * LAID_WORDS + 1]!, metres[corner * LAID_WORDS + 2]!];
  const faces = Array.from({ length: corners / 3 }, (_, nth) => [cornerAt(3 * nth), cornerAt(3 * nth + 1), cornerAt(3 * nth + 2), outOf(3 * nth)] as const)
    .map(([a, b, c, wall]) => ({ wall, middle: scale(add(a, add(b, c)), 1 / 3), across: cross(sub(b, a), sub(c, a)) }))
    .filter(({ across, wall }) => Math.hypot(...across) > FELT.leastFace && dot(normalize(across), wall) > FELT.facesOut);
  return faces.filter((_, nth) => nth % Math.ceil(faces.length / FELT.faces) === 0).map(({ middle, across }) => ({ middle, out: normalize(across) }));
}

const indexed = (faces: readonly WallFaces[]) => hurried(indexedWallPatiently(faces));

function missedOn(faces: readonly WallFaces[], toWorld: (local: Vec3) => Vec3, isSolid: (at: Vec3) => boolean): { readonly seen: number; readonly missed: readonly string[] } {
  const wall = indexed(faces);
  const cells = [...wall.cells.values()].filter(({ kind }) => kind !== 'carved');
  const kinds = [...new Set(cells.map(({ kind }) => kind))];
  const chosen = kinds.flatMap((kind) => cells.filter((cell) => cell.kind === kind).filter((_, nth, all) => nth % Math.ceil(all.length / FELT.cells) === 0));
  const missed: string[] = [];
  let seen = 0;
  for (const { cell, felt } of chosen.map((each) => ({ cell: each, felt: meshBody(laidFelt(wall, each)) }))) for (const { middle, out } of facesOf(wall, cell)) {
    const within = (metres: number): boolean => {
      const at = add(middle, scale(out, metres));
      return isWithin(felt, at) || isSolid(toWorld(at));
    };
    seen += 1;
    const [over, under] = [within(FELT.strays), within(-FELT.strays)];
    if (!under) missed.push(`${cell.kind} ${middle.map((metres) => metres.toFixed(2)).join()} is hollow`);
    else if (over && !isSolid(toWorld(add(middle, scale(out, FELT.strays))))) missed.push(`${cell.kind} ${middle.map((metres) => metres.toFixed(2)).join()} is thicker than drawn`);
  }
  return { seen, missed };
}

function assertBridgeFelt(nth: number): void {
  const bridge = VOLUNA_OF_THE_WORLD.trails!.bridgesOf(WORLD_SEED).filter(isMasonry)[nth]!;
  const faces = Object.values(masonryMesh(bridge, WORLD_SEED)).map((mesh): WallFaces => ({ mesh }));
  const { seen, missed } = missedOn(faces, inFrame(bridge), bridgeGround([bridge]).holds);
  assert.ok(missed.length / seen < FELT.missed, `${missed.length} of ${seen}: ${missed.slice(0, 5).join('; ')}`);
}

test('the stones of the stone bridge are felt where they are drawn', () => assertBridgeFelt(0));

test('the stones of the fortress are felt where they are drawn', () => assertBridgeFelt(1));

test('the stones of the temple are felt where they are drawn, and so are its guardians', () => {
  const temple = templeOn(buildPlanet(WORLD_SEED))!;
  const stones = templeStones(courtMasses(temple));
  const isGround = (at: Vec3): boolean => Math.hypot(...at) < templeTopAt(temple, normalize(at));
  const { seen, missed } = missedOn([stones], inFrame(temple), isGround);
  assert.ok(missed.length / seen < FELT.missed, `${missed.length} of ${seen}: ${missed.slice(0, 9).join('; ')}`);
  const [guardian] = guardianPlaces();
  const wall = indexed([stones]);
  const carved = meshBody(laidFelt(wall, [...wall.cells.values()].find(({ carving }) => carving && dot(sub(carving.at, guardian!.at), sub(carving.at, guardian!.at)) < 1)!));
  const felt = (at: Vec3): boolean => isWithin(carved, add(guardian!.at, turnedWith(guardian!, at)));
  const corners = CARVINGS.guardian().corners('fine').filter((_, nth) => nth % FELT.carved === 0);
  const astray = corners.filter(({ at, rests }) => felt(add(at, scale(rests, FELT.strays))) || !felt(add(at, scale(rests, -FELT.strays))));
  assert.ok(astray.length / corners.length < FELT.inFolds, `${astray.length} of ${corners.length} places on a guardian`);
});

test('a guardian is no post: feet find its back, and the air beside it is free', () => {
  const temple = templeOn(buildPlanet(WORLD_SEED))!;
  const { topAt } = createTempleFlesh(temple, createFeltWalls());
  const [guardian] = guardianPlaces();
  const over = (front: number, side: number): number => {
    const at = worldOf(temple, add(guardian!.at, turnedWith(guardian!, [front, 0.7, side])));
    return topAt(normalize(at)) - Math.hypot(...at) + 0.7;
  };
  assert.ok(Math.abs(over(0.16, 0.17) - 1.35) < 0.1, `the ear is ${over(0.16, 0.17).toFixed(2)} m high`);
  assert.ok(over(0, 0.6) === -Infinity, 'there is nothing beside it');
});

test('the stones of a sanctuary are felt where they are drawn, once it has been raised and as high as it stands', async () => {
  const [sanctuary] = sanctuariesOf(WORLD_SEED);
  const standing = { sanctuary: sanctuary!, lift: -FELT.rising, trunk: 0 };
  const walls = createFeltWalls();
  const { indexWall, settled } = layingHere();
  const flesh = createSanctuaryFlesh(() => [standing], walls);
  const { mesh: { wall } } = sanctuaryModel(sanctuary!);
  const toWorld = ([x, y, z]: Vec3): Vec3 => fromSanctuary(sanctuary!, [x, y - FELT.rising, z]);
  const isBed = (at: Vec3): boolean => {
    const [x, high, z] = toSanctuary(sanctuary!, at);
    return Math.hypot(...at) < radiusOnSanctuary(standing, normalize(at), 0) || stoneFills(sanctuary!.plan, Math.hypot(x, z), Math.atan2(z, x), high + FELT.rising);
  };
  const { seen, missed } = missedOn([wall], toWorld, isBed);
  assert.ok(missed.length / seen < FELT.missed, `${missed.length} of ${seen}: ${missed.slice(0, 9).join('; ')}`);
  const sorted = indexed([wall]);
  const { middle, out } = [...sorted.cells.values()].filter(({ kind }) => kind === 'ashlar').flatMap((cell, nth) => (nth % 40 === 0 ? facesOf(sorted, cell) : [])).find((face) => !isBed(toWorld(add(face.middle, scale(face.out, -FELT.skin)))))!;
  const [under, over] = [-FELT.skin, FELT.strays].map((metres) => toWorld(add(middle, scale(out, metres))));
  assert.equal(flesh.outside(under!, 0.1), Infinity, 'nothing is felt before it is drawn');
  await walls.hearing(indexWall)([wall], sanctuary!);
  flesh.outside(under!, 0.1);
  await settled();
  assert.ok(flesh.outside(under!, 0.1) < 0 && flesh.outside(over!, 0.1) > 0, 'the stone is not where it stands');
});

test('a foot stands on each flagstone of the road as high as it is drawn, and on the lawn between two', () => {
  const roads = VOLUNA_OF_THE_WORLD.trails!.roadsOf(WORLD_SEED);
  const { ground, layRoadsPatiently } = createRoadFlesh(WORLD_SEED);
  const [line] = roads;
  const stretch = stretchesOf(line!, WORLD_SEED, 0)[1]!;
  const { mesh, foot, ahead } = roadPiece(line!, stretch, stretch.seed);
  const up = normalize(foot);
  const frame: BuiltFrame = { foot, ahead, up, aside: cross(ahead, up) };
  const corners = Array.from({ length: mesh.length / WORK_VERTEX_FLOATS }, (_, nth) => worldOf(frame, [...mesh.subarray(nth * WORK_VERTEX_FLOATS, nth * WORK_VERTEX_FLOATS + 3)] as unknown as Vec3));
  const middles = Array.from({ length: corners.length / 3 }, (_, nth) => corners.slice(3 * nth, 3 * nth + 3)).filter(([a, b, c]) => Math.abs(dot(normalize(cross(sub(b!, a!), sub(c!, a!))), up)) > FELT.level).map(([a, b, c]) => scale(add(a!, add(b!, c!)), 1 / 3));
  const topOver = (at: Vec3): number => ground.topUnder(at, Math.hypot(...at), 1);
  assert.equal(topOver(middles[0]!), -Infinity, 'nothing is felt before the road is laid');
  hurried(layRoadsPatiently(roads));
  const astray = middles.filter((at) => Math.abs(topOver(at) - Math.hypot(...at)) > FELT.strays);
  assert.ok(middles.length > 100 && astray.length / middles.length < FELT.missed, `${astray.length} of ${middles.length} places on the flagstones`);
  assert.ok(ground.holds(scale(middles[0]!, 1 - FELT.strays / Math.hypot(...foot))) && !ground.holds(scale(middles[0]!, 1 + 2 * FELT.strays / Math.hypot(...foot))));
  const across = Array.from({ length: 200 }, (_, nth) => topOver(worldOf(frame, [0, 0, (nth / 100 - 1) * 1.5])));
  assert.ok(across.some((top) => top === -Infinity) && across.some((top) => top > 0), 'there is lawn between the stones');
});
