/** @central Holds the seats that stand alone in the world to what they say: the benches of the gardens stand beside a path and look at it, clear of each other, nobody walks through one, and the throne of the airship and a bench are both walked to, sat on and left without a leap. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JOINTS } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { add, distanceBetween, normalize, scale } from '../src/engine/math/vec3.ts';
import { createSeating, createSimulation, type Ground } from '../src/engine/physics/index.ts';
import { buildPlanet, createGardenBenches, gardenAt, gardenSites, PLANET, type RestingPlace, surfaceRadius } from '../src/engine/world/index.ts';
import { airshipIn } from '../src/engine/world/airship/index.ts';

const STEP = 1 / 60;
const STILL = { forward: 0, turn: 0 };
const planet = buildPlanet(7);
const benches = createGardenBenches((direction) => surfaceRadius(planet, direction), planet.seed, planet.recipe.shape.radius + planet.recipe.terrain.seaLevel);
const gardens = gardenSites(planet.seed).slice(0, 12).map(({ centre }) => ({ stand: benches.near(centre), rests: benches.rests(centre) }));
const lawn: Ground = { under: (way) => ({ radius: Math.max(surfaceRadius(planet, way), benches.topAt(way)) }) };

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
      assert.ok(benches.topAt(up) - Math.hypot(...foot) > 0.4);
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
