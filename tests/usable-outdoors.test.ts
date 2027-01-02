/** @central Holds the seats that stand alone in the world to what they say: the benches of the gardens stand beside a path and look at it, clear of each other, nobody walks through one, and the throne of the airship and a bench are both walked to, sat on and left without a leap. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JOINTS } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { add, distanceBetween, normalize, scale } from '../src/engine/math/vec3.ts';
import { createSeating, createSimulation, type Ground } from '../src/engine/physics/index.ts';
import { gardenObjectScatterWgsl } from '../src/engine/gpu/shaders/garden-object.wgsl.ts';
import { layoutOf } from '../src/engine/world/grass-field.ts';
import { buildPlanet, cellKey, furnitureNumber, furnitureRows, gardenAt, gardenBenchesOn, gardenFurnitureOn, GARDEN_OBJECT_LAYER, LAID_ROW_WORDS, gardenSites, PLANET, type RestingPlace, surfaceRadius } from '../src/engine/world/index.ts';
import { airshipIn } from '../src/engine/world/airship/index.ts';

const STEP = 1 / 60;
const STILL = { forward: 0, turn: 0 };
const planet = buildPlanet(7);
const benches = gardenBenchesOn(planet);
const gardens = gardenSites(planet.seed).slice(0, 12).map(({ id }) => {
  const stand = benches.all.filter(({ site }) => site === id);
  return { stand, rests: stand.slice(0, 1).flatMap(({ foot }) => benches.rests(foot)) };
});
const furniture = gardenFurnitureOn(planet);
const lawn: Ground = { under: (way) => ({ radius: Math.max(surfaceRadius(planet, way), furniture.topAt(way)) }) };

function satAndLeft(place: RestingPlace, ground: Ground): void {
  const from = add(place.at, scale(place.faces, 1.2));
  const simulation = createSimulation(ground, normalize(from), scale(place.faces, -1), undefined, undefined, undefined, undefined, undefined, createSeating(() => [place]));
  for (let step = 0; step < 20; step++) simulation.step(STILL, STEP);
  let [leap, forced] = [0, 0];
  const until = (share: number): void => {
    let body = simulation.body();
    for (let seconds = 0; simulation.seating.share() !== share; seconds += STEP) {
      assert.ok(seconds < 14, `${simulation.seating.share()} of the way after ${seconds.toFixed(0)} s`);
      simulation.step(STILL, STEP);
      const next = simulation.body();
      leap = Math.max(leap, ...JOINTS.map((joint) => distanceBetween(next[joint], body[joint])));
      forced = Math.max(forced, worstExcess(next).degrees);
      body = next;
    }
  };
  assert.ok(simulation.tendAtHand(), 'no way to the seat');
  until(1);
  assert.ok(distanceBetween(simulation.body().pelvis, add(place.at, scale(normalize(place.at), place.tall))) < 0.45);
  assert.ok(simulation.tendAtHand(), 'no way off the seat');
  until(0);
  assert.ok(leap < 0.15 && forced < 2, `leaps ${leap.toFixed(3)} m, forced ${forced.toFixed(1)} degrees`);
}

test('the benches of the gardens stand clear of each other beside a path and look at it', () => {
  assert.ok(gardens.flatMap(({ stand }) => stand).length > 40);
  for (const { stand } of gardens) {
    stand.forEach(({ foot, up, ahead }, nth) => {
      assert.ok([0.7, 1, 1.3].some((metres) => gardenAt(scale(normalize(add(up, scale(ahead, metres / PLANET.radius))), PLANET.radius), planet.seed).ground === 'path'), `no path before bench ${nth}`);
      assert.ok(stand.every((other, own) => own === nth || distanceBetween(other.foot, foot) > 0.5));
      assert.ok(furniture.topAt(up) - Math.hypot(...foot) > 0.4);
    });
  }
});

test('a garden bench is walked to, sat on and left', () => {
  for (const { rests } of gardens.slice(0, 4)) if (rests[0]) satAndLeft(rests[0], lawn);
});

test('the throne of the airship is walked to, sat on and left', () => {
  const moorings = airshipIn({ radius: 4767, heightAt: () => 100, seenFrom: [0, 1, 0], looksAt: [0, 0, 1] });
  const [throne] = moorings.restsOf(7);
  const built = moorings.groundOf(7);
  const level = Math.hypot(...throne!.at);
  satAndLeft(throne!, { under: (way) => ({ radius: built.topUnder(way, level, 0.55) }), wood: { isPost: () => false, holds: built.holds } });
});

test('the picture and the feet read one list of benches, and nothing else sets one', () => {
  const { all } = furniture;
  const { count, words } = furnitureRows(furniture);
  assert.equal(count, all.length);
  assert.ok(words.byteLength <= 65_536, 'a card takes no longer list in one uniform');
  const keys = Array.from({ length: count }, (_, row) => words[row * LAID_ROW_WORDS]! >>> 3);
  assert.ok(keys.every((key, row) => row === 0 || key > keys[row - 1]!), 'the list is out of order, so the card cannot find its way in it');
  all.forEach(({ cell, kind }) => assert.equal(words[keys.indexOf(cellKey(cell)) * LAID_ROW_WORDS]! & 7, furnitureNumber(kind)));
  const sets = gardenObjectScatterWgsl(planet, layoutOf(GARDEN_OBJECT_LAYER, PLANET.radius), count).split('\n').filter((line) => /\bemit\(/.test(line) && !/LAMP_POST|LANTERN|fn /.test(line));
  assert.deepEqual(sets.map((line) => line.includes('emit(laid.kind, root, laid.direction')), [true]);
});
