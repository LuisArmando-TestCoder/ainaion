/** @central Holds every fire that stands open to its word that it can burn: whoever walks at a camp fire or a basket in the snow, a hearth of the house or a hearth or stove of a hotel reaches its flames and catches fire, and a hand meets the stones, logs and bars where they are drawn. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { burningLimbsOf } from '../src/engine/body/index.ts';
import { fire } from '../src/engine/mappings/index.ts';
import { type Kindled, kindledAt } from '../src/engine/mappings/fire/index.ts';
import { add, distanceBetween, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createSolidFlesh, hotelFlesh } from '../src/engine/mesh/index.ts';
import { createBracing } from '../src/engine/physics/bracing.ts';
import { createBrushing } from '../src/engine/physics/brushing.ts';
import { createFending } from '../src/engine/physics/fending.ts';
import { type Caverns, createHighland, createSimulation, type Ground, withFeltBuildings, withHighland } from '../src/engine/physics/index.ts';
import { createTouching } from '../src/engine/physics/touching.ts';
import { besideOther, groundOfFrames, NO_BRIDGES, worldOfFrame } from '../src/engine/world/bridges/index.ts';
import { builtChalet, framedChalet } from '../src/engine/world/chalet/index.ts';
import { hotelGround, HOTELS, worldOfHotel } from '../src/engine/world/hotel/index.ts';
import { allStanding, buildPlanet, createSnowStands, PLANET, rootSpace, SNOW_WILD_SOLIDS, snowFires, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import { CAMP_FIRE_FLAMES, FIRE_BASKET_FLAMES } from '../src/engine/world/fire.ts';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';
import { NO_CAVES } from './caveless.ts';
import { missedOn, placesOn } from './support/drawn-places.ts';
import { SOLID_TRIANGLES, trianglesOf } from './support/solid-triangles.ts';

const TICK = 1 / 60;
const TICKS = 200;
const SIDES = 8;
const PLACES = 30;
const HOUSE_RADIUS = 2400;
const ONE_FIRE = 1;
const ROOM = 0.3;
const STANDS_OFF = 1.3;
const AT_A_FIRE = 2;
const ABLAZE = 0.9;
const MOST_ASKED = 30_000;
const ON_THE_SNOW: readonly Vec3[] = [[-69.4, 419.7, 55.4], [-62.3, 263.8, -354.2]];
const { FIRE_KINDS, nothingBurns, stepBurning, TAKES_FIRE, STILL } = fire;

interface Setting {
  readonly land: Ground;
  readonly beneath?: Caverns;
  readonly placeOf: (spot: Vec3) => Vec3;
  readonly tally?: { triangles: number };
}

interface Hearth {
  readonly flames: readonly Kindled[];
  readonly floor: number;
  readonly isRoom: (spot: Vec3) => boolean;
}

const middleOf = ({ from, to }: Kindled): Vec3 => mix(from, to, 0.5);

const hearthsAmong = (flames: readonly Kindled[], floor: number, isRoom: Hearth['isRoom']): readonly Hearth[] => flames.filter(({ burns }) => FIRE_KINDS[burns].power >= FIRE_KINDS.hearth.power).reduce<Kindled[][]>((fires, flame) => {
  const own = fires.find(([first]) => distanceBetween(middleOf(first!), middleOf(flame)) < ONE_FIRE);
  if (own) own.push(flame);
  else fires.push([flame]);
  return fires;
}, []).map((own) => ({ flames: own, floor, isRoom }));

const walkersRound = ({ flames, floor, isRoom }: Hearth): readonly (readonly [from: Vec3, toward: Vec3])[] => {
  const [x, , z] = scale(flames.map(middleOf).reduce(add), 1 / flames.length);
  return Array.from({ length: SIDES }, (_, nth): readonly [Vec3, Vec3] => {
    const way = (nth / SIDES) * 2 * Math.PI;
    return [[x + Math.cos(way) * STANDS_OFF, floor, z + Math.sin(way) * STANDS_OFF], [x, floor, z]];
  }).filter(([from]) => isRoom(from));
};

function catchesFire({ land, beneath, placeOf, tally }: Setting, { flames }: Hearth, from: Vec3, toward: Vec3): boolean {
  const stands = placeOf(from);
  const burns = flames.map((flame) => kindledAt(flame, placeOf));
  const simulation = createSimulation(land, stands, normalize(tangentPart(sub(placeOf(toward), stands), normalize(stands))), undefined, undefined, undefined, undefined, beneath, undefined, undefined, undefined, undefined, undefined, undefined, createTouching([createBracing(), createFending(), createBrushing()]));
  let burning = nothingBurns;
  const isAblaze = (): boolean => burning.limbs.some(({ heat }) => heat > ABLAZE);
  for (let tick = 0; tick < TICKS && !isAblaze(); tick++) {
    const before = tally?.triangles ?? 0;
    simulation.step({ forward: 1, turn: 0 }, TICK);
    assert.ok((tally?.triangles ?? 0) - before < MOST_ASKED, `one step beside a fire looks at ${(tally?.triangles ?? 0) - before} triangles`);
    burning = stepBurning(burning, burningLimbsOf(simulation.body()), burns, TAKES_FIRE.person, { wind: STILL, isRolling: false, isWet: () => false }, TICK);
  }
  return isAblaze();
}

const isReached = (setting: Setting, hearth: Hearth): boolean => walkersRound(hearth).some(([from, toward]) => catchesFire(setting, hearth, from, toward));

const planet = buildPlanet(WORLD_SEED);
const stands = createSnowStands(planet, WORLD_SEED);
const tally = { triangles: 0 };
const snowFlesh = createSolidFlesh(SNOW_WILD_SOLIDS, allStanding([stands]).near, tally);
const snow = withFeltBuildings(
  { sea: 0, under: (direction) => ({ radius: Math.max(surfaceRadius(planet, direction), stands.topAt(direction)) }), freeAt: snowFlesh.outside, wood: { isPost: () => false, holds: (point) => snowFlesh.outside(point, 1e-4) < 0 } },
  { isFelt: () => true, topAt: stands.topAt, floorAt: (direction) => surfaceRadius(planet, direction) },
);
const standing = ON_THE_SNOW.flatMap((at) => stands.near(at));
const FLAMES = { 'camp fire': CAMP_FIRE_FLAMES, 'fire basket': FIRE_BASKET_FLAMES } as const;

for (const kind of ['camp fire', 'fire basket'] as const) {
  const solid = standing.find((one) => one.kind === kind)!;
  const placeOf = (spot: Vec3): Vec3 => worldOfFrame(solid, spot);

  test(`a hand meets the ${kind} where it is drawn`, () => {
    const drawn = { mesh: trianglesOf(SNOW_WILD_SOLIDS[kind]), ...SOLID_TRIANGLES };
    const places = placesOn(drawn, PLACES, diceOf(WORLD_SEED, 5)).filter(({ at: [, y] }) => y > 0.02);
    assert.deepEqual(missedOn(drawn, places, (at, within) => snowFlesh.outside(placeOf(at), within)).map(({ at }) => at), []);
  });

  test(`flames burn on the ${kind} where it stands`, () => {
    const fires = snowFires(planet, WORLD_SEED);
    while (fires.near(solid.foot, AT_A_FIRE).length === 0);
    FLAMES[kind].forEach((flame) => assert.ok(fires.near(solid.foot, AT_A_FIRE).some(({ from }) => distanceBetween(from, placeOf(flame.from)) < 1e-6)));
  });

  test(`whoever walks at the ${kind} from any side catches fire`, () => {
    const hearth: Hearth = { flames: FLAMES[kind], floor: 0, isRoom: () => true };
    assert.ok(walkersRound(hearth).every(([from, toward]) => catchesFire({ land: snow, placeOf, tally }, hearth, from, toward)));
  });
}

test('whoever walks into the hearth of the house by the lake catches fire', () => {
  const house = builtChalet({ up: [0, 1, 0], ahead: [1, 0, 0] }, { radius: HOUSE_RADIUS, heightAt: () => 0 });
  const built = groundOfFrames([framedChalet(house)]);
  const placeOf = (spot: Vec3): Vec3 => worldOfFrame(house, spot);
  const land: Ground = { under: (way) => ({ radius: Math.max(HOUSE_RADIUS, built.topUnder(normalize(way), HOUSE_RADIUS + 1, 0.55)) }), wood: { isPost: () => false, holds: built.touches }, freeAt: built.freeAt, sea: 0 };
  const hearths = hearthsAmong(house.pieces.flatMap(({ flames }) => flames), 0, () => true);
  assert.ok(hearths.length > 0);
  hearths.forEach((hearth) => assert.ok(isReached({ land, placeOf }, hearth)));
});

const space = rootSpace({ foot: scale(normalize([0.3, 0.8, 0.4]), PLANET.radius), inward: [0.2, 0.1, 1] });
const beneath = withHighland(NO_CAVES, createHighland(space, undefined, besideOther(NO_BRIDGES, hotelGround(space, hotelFlesh))));
const bare: Ground = { under: () => ({ radius: PLANET.radius }), sea: 0 };

for (const hotel of HOTELS) {
  test(`whoever walks at a hearth or a stove of ${hotel.name} catches fire`, () => {
    const frame = hotel.frameIn(space);
    const hearths = hotel.cells.flatMap(({ name, low, high }) => hearthsAmong(hotel.furniture.get(name)!.flames, low[1], ([x, , z]) => x > low[0] + ROOM && x < high[0] - ROOM && z > low[2] + ROOM && z < high[2] - ROOM).map((hearth) => ({ name, hearth })));
    const cold = hearths.filter(({ hearth }) => !isReached({ land: bare, beneath, placeOf: (spot) => worldOfHotel(frame, spot) }, hearth)).map(({ name }) => name);
    assert.ok(hearths.length > 0);
    assert.deepEqual(cold, []);
  });
}
