/** @central One wind, and one answer to how sheltered a point is: indoors, beneath the land, and between things that rise around, the air calms for the being, the ears, the sand and the plants together, without a jump on the way in. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { add, distanceBetween, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createSimulation, createWindField, type Ground, type WindField } from '../src/engine/physics/index.ts';
import { createShelter, fromSanctuary, fromShrine, SANCTUARY, sanctuariesOf, sanctuaryPlace, SEA_RADIUS, SHELTER, type Shelter, shrineOn, shrinePlace, WIND, WORLD_SEED } from '../src/engine/world/index.ts';
import { weatherFor } from '../src/engine/world/sand-weather.ts';
import { localOf, ORIGIN, pointAt, SPHERE_RADIUS } from './support/terrains.ts';

const STEP = 1 / 60;
const OPEN = (): number => 0;
const flat = (): number => SPHERE_RADIUS;
const up = normalize(ORIGIN);
const ahead = normalize(add(pointAt(0, 1), scale(pointAt(0, 0), -1)));
const shrine = shrineOn({ foot: pointAt(0, 0), up, ahead });

function shrineLand(isOpen: boolean): { readonly ground: Ground; readonly shelter: Shelter | undefined } {
  const shelter = isOpen ? undefined : createShelter(() => [shrinePlace(shrine)], OPEN);
  const floor = length(shrine.floor);
  return { ground: { under: () => ({ radius: floor }), ...(shelter && { shelter }) }, shelter };
}

const inHall = shrineLand(false);

function gale(heightAt: (direction: Vec3) => number, at: Vec3, shelter?: Shelter): WindField {
  const field = createWindField(heightAt, normalize(at), 7, undefined, shelter);
  field.blowHard(true);
  for (let elapsed = 0; elapsed < 10; elapsed += STEP) field.step({ position: at, velocity: [0, 0, 0] }, STEP);
  return field;
}

test('in a gale the hand goes up in the open and stays down inside the temple', () => {
  const raised = [true, false].map((isOpen) => {
    const { ground } = shrineLand(isOpen);
    let highest = 0;
    for (const turn of [0, 1, 2, 3]) {
      const way = turn % 2 ? shrine.side : shrine.front;
      const simulation = createSimulation(ground, up, scale(way, turn > 1 ? -1 : 1));
      simulation.wind.blowHard(true);
      for (let elapsed = 0; elapsed < 12; elapsed += STEP) simulation.step({ forward: 0, turn: 0 }, STEP);
      highest = Math.max(highest, simulation.shield().raise);
    }
    return highest;
  });
  assert.ok(raised[0]! > 0.9, `only ${raised[0]!.toFixed(2)} in the open`);
  assert.ok(raised[1]! < 0.01, `${raised[1]!.toFixed(2)} inside`);
});

test('walking in through the temple door the wind dies down without a jump, for the being and the plants alike', () => {
  const field = gale(() => length(shrine.floor), shrine.floor, inHall.shelter);
  const speeds: number[] = [];
  for (let front = 16; front > 0; front -= 0.07) {
    const at = fromShrine(shrine, [front, 0, 0]);
    speeds.push(length(field.at(at)));
  }
  assert.ok(speeds[0]! > WIND.gale * 0.6 && speeds.at(-1)! < speeds[0]! * 0.05);
  speeds.slice(1).forEach((speed, index) => assert.ok(Math.abs(speed - speeds[index]!) < WIND.gale * 0.08, `jumps from ${speeds[index]} to ${speed}`));
  assert.ok(length(field.over(shrine.floor)) < WIND.gale * 0.1);
});

test('ruins calm their courts, their halls almost wholly, and leave the shore alone', () => {
  const sanctuary = sanctuariesOf(WORLD_SEED)[0]!;
  const { shutAt } = createShelter(() => [sanctuaryPlace({ sanctuary, lift: 0, trunk: 1 })], OPEN);
  const shutOn = (radius: number, height: number = SANCTUARY.floor): number => shutAt(fromSanctuary(sanctuary, [radius, height, 0]));
  assert.ok(shutOn(9) > 0.5);
  assert.ok(sanctuary.plan.halls.slice(1, -1).every(({ middle }) => shutOn(middle) > 0.9));
  assert.equal(shutOn(sanctuary.plan.floorRadius + 1), 0);
  assert.equal(shutOn(9, 25), 0);
  assert.equal(createShelter(() => [sanctuaryPlace({ sanctuary, lift: -SANCTUARY.sunk, trunk: 1 })], OPEN).shutAt(scale(sanctuary.up, SEA_RADIUS)), 0);
});

test('a cave or a deep pit is calm by itself, and a footprint is not a cave', () => {
  const { shutAt } = createShelter(() => [], flat);
  const under = (metres: number): number => shutAt(scale(up, SPHERE_RADIUS - metres));
  assert.deepEqual([0, 0.3].map(under), [0, 0]);
  assert.ok(under(1.5) > 0.2 && under(1.5) < 0.8);
  assert.ok(under(4) >= SHELTER.indoors);
});

const canyon = (direction: Vec3): number => {
  const { east, north } = localOf(direction);
  return SPHERE_RADIUS + (Math.max(Math.abs(east), Math.abs(north)) > 9 ? 40 : 0);
};

test('between high rocks the wind all but ceases, and above them it is whole', () => {
  const [open, between] = [gale(flat, pointAt(0, 0)), gale(canyon, pointAt(0, 0))];
  const here = length(between.at(pointAt(0, 0)));
  assert.ok(here < length(open.at(pointAt(0, 0))) * 0.3, `${here.toFixed(1)} m/s between the rocks`);
  assert.equal(between.calmAt(scale(up, SPHERE_RADIUS + 80)), 0);
});

test('open land and gentle hills keep their wind', () => {
  const hills = (direction: Vec3): number => {
    const { east, north } = localOf(direction);
    return SPHERE_RADIUS + 4 * Math.sin(east / 14) * Math.cos(north / 14);
  };
  for (const land of [flat, hills]) assert.ok(gale(land, scale(up, land(up))).calmAt(scale(up, land(up))) < 0.02);
});

test('the shelter of one spot does not reach another spot far away', () => {
  const field = gale(() => length(shrine.floor), shrine.floor, inHall.shelter);
  const away = fromShrine(shrine, [40, 0, 0]);
  assert.ok(distanceBetween(away, shrine.floor) > 39 && length(field.at(away)) > WIND.gale * 0.5);
});

test('footprints last where no wind blows, and fill in the open as before', () => {
  const [open, calm] = [weatherFor(60, [1, 0], 1), weatherFor(60, [1, 0], 1, 0)];
  assert.ok(open.keep < 1 && open.spread > 0);
  assert.deepEqual([calm.keep, calm.spread, calm.drift], [1, 0, 0]);
  assert.deepEqual(weatherFor(60, [1, 0], 1, 1), open);
});

test('only the wind field weighs shelter, so nothing silences the wind on its own', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts'));
  const readers = files.filter((file) => /\bshutAt\(|\bleeFrom\(|stormWindAt\(/.test(readFileSync(`src/${file}`, 'utf8'))).sort();
  assert.deepEqual(readers, ['engine/physics/simulation.ts', 'engine/physics/wind.ts', 'engine/world/shelter.ts', 'engine/world/tree-storm.ts']);
});
