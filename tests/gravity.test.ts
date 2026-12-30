/** @central One law of gravity holds everywhere: it grows with mass, weakens with distance, and inside a world fades toward the centre. The being jumps the higher the deeper it stands, even at the very core it comes down again whole, and a ship far out is bent by whatever mass is near. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AT_THE_CORE, asDenseAs, GRAVITY, type Mass, massPulling, pullOf, strengthAt, weightAt } from '../src/engine/gravity/index.ts';
import { dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createHighland, createCaverns, withHighland } from '../src/engine/physics/index.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { slideStep, NO_SKID } from '../src/engine/physics/sliding.ts';
import { type FlightSpace, HANDS_OFF, standingCraft, stepCraft, type Craft } from '../src/engine/physics/spaceflight.ts';
import { createWalker, gravityOf, type Ground, stepWalker } from '../src/engine/physics/walker.ts';
import { caveSpace } from '../src/engine/world/cave/cave-space.ts';
import { planCave } from '../src/engine/world/cave/cave-plan.ts';
import { shapeCave } from '../src/engine/world/cave/cave-shape.ts';
import { planGallery } from '../src/engine/world/cave/gallery-plan.ts';
import { planetMass, SATURN_MASS } from '../src/engine/world/masses.ts';
import { FIRST_PLANET } from '../src/engine/world/planets/first-planet.ts';
import { VOLUNA_MASS, volunaAt } from '../src/engine/world/planets/voluna.ts';
import { planRoots } from '../src/engine/world/roots/root-plan.ts';
import { rootSpace } from '../src/engine/world/roots/root-space.ts';
import { ORBIT_METRES } from '../src/engine/world/saturn.ts';
import { DAY_SECONDS, MOON, moonPosition } from '../src/engine/world/sky.ts';
import { spacePlace } from '../src/engine/world/space/frames.ts';
import { createStarMap } from '../src/engine/world/space/star-map.ts';

const STEP = 1 / 60;
const UP: Vec3 = [0, 1, 0];
const TERRA = planetMass(FIRST_PLANET);
const MAP = createStarMap(FIRST_PLANET, volunaAt(rootSpace({ foot: [0, 430, 0], inward: [0, 0, 1] })));
const pullInSpace = (at: Vec3, seconds: number): Vec3 => MAP.pullAt(spacePlace('terra', at), seconds);
const near = (value: number, wanted: number, share: number, what: string): void => assert.ok(Math.abs(value - wanted) <= Math.abs(wanted) * share, `${what}: ${value} instead of ${wanted}`);

const floorAt = (mass: Mass, radius: number): Ground => ({ under: () => ({ radius }), pullAt: (position) => weightAt(mass, length(position)) });

function jumpFrom(mass: Mass, radius: number): number {
  const ground = floorAt(mass, radius);
  let walker = createWalker(UP, [0, 0, 1], ground);
  let highest = 0;
  for (let tick = 0; tick < 1800; tick++) {
    walker = stepWalker(walker, { forward: 0, turn: 0, jump: tick < 30 }, STEP, ground).state;
    highest = Math.max(highest, length(walker.position) - radius);
  }
  assert.ok(walker.grounded, `from ${radius} m it came down again`);
  return highest;
}

test('the pull is that of the recipe on the ground, a quarter at twice the distance, half of it half way down, and none at the centre', () => {
  for (const mass of [TERRA, VOLUNA_MASS]) {
    near(strengthAt(mass, mass.radius), GRAVITY, 1e-9, 'on the ground');
    near(strengthAt(mass, 2 * mass.radius), GRAVITY / 4, 1e-9, 'twice as far');
    near(strengthAt(mass, mass.radius / 2), GRAVITY / 2, 1e-9, 'half way down');
    assert.equal(length(pullOf(mass, mass.at)), 0);
    near(strengthAt(mass, mass.radius * (1 - 1e-9)), strengthAt(mass, mass.radius * (1 + 1e-9)), 1e-6, 'through the ground');
  }
});

test('a world of the same size with less mass pulls less, and so does a smaller world of the same stone', () => {
  const light = massPulling([0, 0, 0], 400, 2);
  const heavy = massPulling([0, 0, 0], 400, 6);
  near(strengthAt(heavy, 900) / strengthAt(light, 900), heavy.kilograms / light.kilograms, 1e-9, 'pull goes with mass');
  near(strengthAt(asDenseAs(heavy, [0, 0, 0], 100), 100), 6 / 4, 1e-9, 'a quarter as wide');
});

test('the deeper the being stands, the higher it jumps, and at the core it still comes down', () => {
  const heights = [1, 0.75, 0.5, 0.25, AT_THE_CORE.lightest].map((share) => jumpFrom(VOLUNA_MASS, VOLUNA_MASS.radius * share));
  heights.slice(1).forEach((height, index) => assert.ok(height > heights[index]! * 1.2, heights.map((each) => each.toFixed(2)).join(', ')));
  near(jumpFrom(VOLUNA_MASS, 30), heights.at(-1)!, 0.1, 'close to the centre it is no lighter');
});

test('whoever jumps and runs near the core keeps a whole body', () => {
  const simulation = createSimulation(floorAt(VOLUNA_MASS, VOLUNA_MASS.radius * AT_THE_CORE.lightest), UP);
  for (let tick = 0; tick < 1200; tick++) {
    simulation.step({ forward: tick < 700 ? 2.5 : 0, turn: tick % 200 < 60 ? 0.6 : 0, jump: tick % 300 < 20, slide: tick % 300 > 280 }, STEP);
    const { pelvis, head } = simulation.body();
    const tall = length(sub(head, pelvis));
    assert.ok(tall > 0.3 && tall < 0.9, `at tick ${tick} the head is ${tall} m from the hips`);
    assert.ok(length(sub(pelvis, simulation.walker().position)) < 2, `at tick ${tick} the body left itself`);
  }
});

test('a weaker pull gives the feet less to hold on in a slide', () => {
  const slid = (gravity: number) => slideStep(NO_SKID, { speed: 5, forward: 3.3, turn: 0, slope: 0, sideSlope: 0, gravity }, STEP);
  near((5 - slid(GRAVITY / 2).speed) / (5 - slid(GRAVITY).speed), 0.5, 1e-6, 'drag');
});

test('the caves pull at their door as the pass does that leads to them, and less than the ground above', () => {
  const site = { foot: scale(UP, 430), inward: [0, 0, 1] as Vec3 };
  const shape = shapeCave(planCave());
  const [caves, roots] = [caveSpace(site, shape.bounds), rootSpace(site)];
  const beneath = withHighland(createCaverns(caves, shape, planGallery()), createHighland(roots));
  const land: Ground = floorAt(TERRA, TERRA.radius);
  const feltAt = (position: Vec3): number => {
    beneath.attend(position);
    return gravityOf(beneath.withCaves(land), position);
  };
  const [inPass, atDoor, below, above] = [feltAt(roots.worldOf(planRoots().pass)), feltAt(caves.worldOf([0, 0, 2])), feltAt(caves.worldOf([0, -20, 2])), feltAt(roots.worldOf([0, VOLUNA_MASS.radius - 4600, 0]))];
  near(atDoor, inPass, 1e-3, 'at the door');
  assert.ok(below < atDoor && atDoor < above * 0.97, `${below}, ${atDoor}, ${above}`);
  near(feltAt(scale(UP, TERRA.radius)), GRAVITY, 1e-6, 'outside');
});

test('on the ground the moon and Saturn are hardly felt, and Saturn weighs what holds the planet on its orbit', () => {
  for (const seconds of [0, 200, 500]) for (const way of [UP, [1, 0, 0], [0, 0, -1]] as const) {
    const at = scale(way, TERRA.radius);
    assert.ok(length(sub(pullInSpace(at, seconds), pullOf(TERRA, at))) < GRAVITY * 0.005);
  }
  near(length(pullOf(SATURN_MASS, TERRA.at)), (2 * Math.PI / DAY_SECONDS) ** 2 * ORBIT_METRES, 1e-6, 'on its orbit');
  assert.equal(length(pullInSpace(TERRA.at, 0)), 0);
});

test('close to the moon its own pull leads, and close to Saturn that of Saturn', () => {
  const moon = moonPosition(0);
  const beside = scale(normalize(moon), length(moon) + MOON.radius);
  assert.ok(dot(normalize(pullInSpace(beside, 0)), normalize(sub(moon, beside))) > 0.9);
  const toSaturn = normalize(SATURN_MASS.at);
  const half = scale(toSaturn, ORBIT_METRES / 2);
  assert.ok(dot(pullInSpace(half, 0), toSaturn) > 0);
});

test('a ship that rests far out falls toward the planet, and one near the ground is carried by its engines', () => {
  const still: FlightSpace = { surfaceRadius: () => TERRA.radius, seaRadius: TERRA.radius, rooms: [] };
  const space: FlightSpace = { ...still, pullAt: (at) => pullInSpace(at, 0) };
  const sunkFrom = (height: number, pulled: FlightSpace): number => {
    const at = scale(UP, TERRA.radius + height);
    let craft: Craft = { ...standingCraft({ at, turn: [0, 0, 0, 1] }), mode: 'flying', floor: TERRA.radius + 7 };
    for (let tick = 0; tick < 300; tick++) craft = stepCraft(craft, HANDS_OFF, pulled, STEP);
    return length(at) - length(craft.at);
  };
  assert.ok(sunkFrom(500, space) > 1 && sunkFrom(500, space) > sunkFrom(3000, space));
  near(sunkFrom(60, space) + 1, sunkFrom(60, still) + 1, 1e-6, 'near the ground');
});
