/** @central Bracing knows no kinds of wall. The same being is set beside the walls the world is really made of, a corridor and a room of the hotel, the caves, a tower of rock, a tree and a sanctuary, and each time a hand goes out to the wall, stays at one place, keeps at ease and never shakes. Nothing in `bracing.ts` names any of them. Add a wall to WALLS when a new kind of building or rock comes into the world. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SIDES } from '../src/engine/body/anatomy.ts';
import { armExcess, armTurns } from '../src/engine/body/arm-joints.ts';
import { add, anyPerpendicular, cross, distanceBetween, hurried, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { besideStone, createFeltWalls, createPaintedFlesh, createSanctuaryFlesh, type Raise, sanctuaryModel } from '../src/engine/mesh/index.ts';
import { BRACING, createBracing, legStrain } from '../src/engine/physics/bracing.ts';
import { createBrushing } from '../src/engine/physics/brushing.ts';
import { createFending } from '../src/engine/physics/fending.ts';
import { type Caverns, createCaverns, createHighland, createSimulation, type Ground, planetGround, withHighland, withPlantedTrees } from '../src/engine/physics/index.ts';
import { solidIn } from '../src/engine/physics/surface.ts';
import { createTouching } from '../src/engine/physics/touching.ts';
import { buildPlanet, caveFloorAt, caveSiteNear, caveSpace, createForest, createRocks, FIRST_HOME, fromSanctuary, layCaveFloorPatiently, planCave, planGallery, PLANET, rootSpace, sanctuariesOf, shapeCave, wayPoints, WORLD_SEED } from '../src/engine/world/index.ts';
import type { Standing } from '../src/engine/world/sanctuary-site.ts';
import { layingHere } from './support/laid-here.ts';
import { besideOther, NO_BRIDGES } from '../src/engine/world/bridges/index.ts';
import { hotelGround, HOTELS, type HotelSpot, worldOfHotel } from '../src/engine/world/hotel/index.ts';
import { type ArmFrame, armTurnsBetween, tremblingArms } from './support/arm-turns.ts';
import { NO_CAVES } from './caveless.ts';
import { hotelFlesh } from '../src/engine/mesh/index.ts';

const TICK = 1 / 60;
const TICKS = 300;
const SETTLED = 120;
const STANDS_OFF = 0.4;
const MOST = { strays: 0.002, misses: 0.06, beyondRange: 1 } as const;
const FEELS = { height: 0.9, step: 0.02, farthest: 30 } as const;

const BESIDE_STONES: Vec3 = [25.9, 0, 2.6];
const NO_WOOD = { holds: () => false, carries: () => undefined, freeAt: () => Infinity } as const;

interface Setting {
  readonly land: Ground;
  readonly beneath?: Caverns;
  readonly from: Vec3;
  readonly toward: Vec3;
}

const bare: Ground = { under: () => ({ radius: PLANET.radius }), sea: 0 };
const planet = buildPlanet(WORLD_SEED);
const outward = (at: Vec3, from: Vec3): Vec3 => normalize(tangentPart(sub(at, from), normalize(from)));
const onLand = (land: Ground, direction: Vec3): Vec3 => scale(normalize(direction), land.under(normalize(direction)).radius);

function inTheCaves(place: number): Setting {
  const plan = planCave();
  const shape = shapeCave(plan);
  const floor = hurried(layCaveFloorPatiently(shape));
  const space = caveSpace(caveSiteNear(FIRST_HOME, { radiusAt: () => PLANET.radius, sea: 0, mountains: [], rockAt: () => 0, isFree: () => true }), shape.bounds);
  const beneath = createCaverns(space, shape, planGallery());
  beneath.open(floor);
  const way = wayPoints(plan);
  const [x, y, z] = way[Math.round(place * (way.length - 2))]!;
  return { land: bare, beneath, from: space.worldOf([x, caveFloorAt(floor, x, z) ?? y, z]), toward: space.across };
}

function inTheHotel(name: string): Setting {
  const space = rootSpace({ foot: scale(normalize([0.3, 0.8, 0.4]), PLANET.radius), inward: [0.2, 0.1, 1] });
  const highland = createHighland(space, undefined, besideOther(NO_BRIDGES, hotelGround(space, hotelFlesh)));
  const [hotel] = HOTELS;
  const frame = hotel!.frameIn(space);
  const { low, high } = hotel!.cellNamed(name);
  const middle: HotelSpot = [(low[0] + high[0]) / 2, low[1] + 0.02, (low[2] + high[2]) / 2];
  const isLongAhead = high[0] - low[0] > high[2] - low[2];
  const from = worldOfHotel(frame, middle);
  return { land: bare, beneath: withHighland(NO_CAVES, highland), from, toward: outward(worldOfHotel(frame, [middle[0] + (isLongAhead ? 0 : 1), middle[1], middle[2] + (isLongAhead ? 1 : 0)]), from) };
}

const WAYS_ROUND = 8;
const canStandAt = (land: Ground, position: Vec3, forward: Vec3): boolean => legStrain({ position, forward }, land).strain < BRACING.strain.full;

function atARock(kind: string): Setting {
  const rocks = createRocks(planet, () => true);
  const land = planetGround(planet, undefined, undefined, undefined, undefined, rocks);
  const rock = rocks.all.find((each) => each.kind === kind && land.under(each.up).radius > PLANET.radius + 8)!;
  for (let way = 0; way < WAYS_ROUND; way++) {
    const out = rotateAround(anyPerpendicular(rock.up), rock.up, (2 * Math.PI * way) / WAYS_ROUND);
    const from = onLand(land, add(scale(rock.up, PLANET.radius), scale(out, 22)));
    const setting: Setting = { land, from, toward: outward(rock.foot, from) };
    const at = besideWall(setting);
    if (canStandAt(land, at, alongWall(setting, at))) return setting;
  }
  throw new Error(`nobody can stand beside the ${kind}`);
}

function atATree(): Setting {
  const forest = createForest(planet, () => true);
  hurried(forest.plantAll(FIRST_HOME));
  const land = planetGround(planet, undefined, undefined, forest);
  const tree = forest.plots().flatMap(({ trees }) => trees)[0]!;
  const from = onLand(land, add(scale(tree.up, PLANET.radius), scale(anyPerpendicular(tree.up), 2)));
  return { land, from, toward: outward(scale(tree.up, PLANET.radius), from) };
}

async function atTheTreeOfASanctuary(): Promise<Setting> {
  const sanctuary = sanctuariesOf(WORLD_SEED)[0]!;
  const standing = [{ sanctuary, lift: 0, trunk: 1 }];
  const trees = createPaintedFlesh({ ruins: () => standing, lone: () => undefined });
  const raise = trees.hearing((async () => sanctuaryModel(sanctuary)) as unknown as Raise);
  await raise({ raises: 'sanctuary', plan: sanctuary.plan, biome: sanctuary.biome });
  const land = withPlantedTrees(planetGround(planet, () => standing), trees);
  const from = onLand(land, fromSanctuary(sanctuary, [5, 0, 0]));
  return { land, from, toward: outward(scale(sanctuary.up, PLANET.radius), from) };
}

async function atTheStonesOfASanctuary(): Promise<Setting> {
  const sanctuary = sanctuariesOf(WORLD_SEED)[0]!;
  const standing = (): readonly Standing[] => [{ sanctuary, lift: 0, trunk: 1 }];
  const walls = createFeltWalls();
  const { indexWall, settled } = layingHere();
  await walls.hearing(indexWall)([sanctuaryModel(sanctuary).mesh.wall], sanctuary);
  const flesh = createSanctuaryFlesh(standing, walls);
  const land = planetGround(planet, standing, undefined, undefined, undefined, undefined, besideStone(NO_WOOD, flesh));
  const from = onLand(land, fromSanctuary(sanctuary, BESIDE_STONES));
  flesh.outside(from, 1);
  await settled();
  return { land, from, toward: outward(scale(sanctuary.up, PLANET.radius), from) };
}

const WALLS: Readonly<Record<string, () => Setting | Promise<Setting>>> = {
  'the wall of a hallway of the hotel': () => inTheHotel('hallway 0.4'),
  'the wall of a room of the hotel': () => inTheHotel('the tea room'),
  'the wall of the caves': () => inTheCaves(0.4),
  'the wall of the caves further in': () => inTheCaves(0.78),
  'a mesa': () => atARock('mesa'),
  'a pillar of rock': () => atARock('pillar'),
  'the trunk of a tree': atATree,
  'the stones of a sanctuary': atTheStonesOfASanctuary,
  'the tree of a sanctuary': atTheTreeOfASanctuary,
};

const alongWall = ({ toward }: Setting, at: Vec3): Vec3 => cross(toward, normalize(at));

function besideWall({ land, beneath, from, toward }: Setting): Vec3 {
  beneath?.attend(from);
  const ground = beneath?.withCaves(land) ?? land;
  const isSolid = solidIn(ground);
  let at = from;
  for (let metres = 0; metres < FEELS.farthest; metres += FEELS.step) {
    const next = scale(normalize(add(at, scale(toward, FEELS.step))), length(at));
    const stands = scale(normalize(next), ground.under(normalize(next)).radius);
    const isWall = isSolid(add(at, add(scale(toward, STANDS_OFF), scale(normalize(at), FEELS.height))));
    if (isWall) return at;
    at = stands;
  }
  throw new Error('no wall was met');
}

for (const [name, setting] of Object.entries(WALLS)) {
  test(`beside ${name} a hand goes out, stays at one place at ease and never shakes`, async () => {
    const place = await setting();
    const at = besideWall(place);
    const bracing = createBracing();
    const touching = createTouching([createFending(), bracing, createBrushing()]);
    const simulation = createSimulation(place.land, at, alongWall(place, at), undefined, undefined, undefined, undefined, place.beneath, undefined, undefined, undefined, undefined, undefined, bracing, touching);
    let before = { body: simulation.body(), hands: simulation.hands() };
    const film = Array.from({ length: TICKS }, () => {
      simulation.step({ forward: 0, turn: 0 }, TICK);
      const now = { body: simulation.body(), hands: simulation.hands() };
      const held = { L: touching.held('handL'), R: touching.held('handR') };
      const turns = armTurnsBetween(before, now, TICK);
      before = now;
      return { ...now, held, turns, isTouching: (side): boolean => held[side] !== null } satisfies ArmFrame & Record<string, unknown>;
    });
    assert.deepEqual(tremblingArms(film), []);
    const settled = film.slice(SETTLED);
    const braced = SIDES.filter((side) => settled.every(({ held }) => held[side]?.purpose === 'brace'));
    assert.ok(braced.length > 0, 'no hand stayed at the wall');
    braced.forEach((side) => settled.forEach(({ body, hands, held }) => {
      const touch = held[side]!;
      assert.ok(distanceBetween(touch.at, settled[0]!.held[side]!.at) < MOST.strays, 'the hand moved to another place');
      assert.ok(touch.miss < MOST.misses, `the palm is ${(touch.miss * 100).toFixed(1)} cm from its place`);
      const excess = armExcess(armTurns(body, side, hands[side].palm));
      assert.ok(excess.degrees < MOST.beyondRange, `${excess.turn} is ${excess.degrees.toFixed(1)} degrees beyond its range`);
    }));
  });
}
