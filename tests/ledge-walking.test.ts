/** @central Walking with the feet beside the edge of a ledge. A foot that lands over the edge keeps its length, so its toe is not thrown onto the other level and the trunk stays quiet, with hands at the wall and without. Test every new way of setting a foot down here. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frameOf } from '../src/engine/body/frames.ts';
import { dot, normalize, sub, type Vec3 } from '../src/engine/math/index.ts';
import { createSimulation, PACES, planetGround } from '../src/engine/physics/index.ts';
import { createTouching } from '../src/engine/physics/touching.ts';
import { buildPlanet, fromShrine, SHRINE, templeOn, templeTopAt, WORLD_SEED } from '../src/engine/world/index.ts';

const TICK = 1 / 60;
const TICKS = 420;
const MOST_TURNED = { chest: 3, pelvis: 8 } as const;
const planet = buildPlanet(WORLD_SEED);
const temple = templeOn(planet)!;
const ground = planetGround(planet, undefined, undefined, undefined, undefined, { topAt: (direction) => templeTopAt(temple, direction) });
const alongTheHall = SHRINE.hall.side - 0.5;
const [from, to] = [-7, 0].map((metres) => fromShrine(temple.shrine, [metres, 0, alongTheHall])) as [Vec3, Vec3];
const noHands = createTouching([]);

const degreesBetween = (a: Vec3, b: Vec3): number => (Math.acos(Math.min(1, dot(a, b))) * 180) / Math.PI;

for (const [name, touching] of [['with a hand at the wall', undefined], ['with no hands', noHands]] as const) {
  test(`past the ledge in the temple hall ${name}: chest and hips never twitch`, () => {
    const simulation = createSimulation(ground, normalize(from), sub(to, from), undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, touching);
    const framesNow = () => ({ chest: frameOf(simulation.body(), 'chest'), pelvis: frameOf(simulation.body(), 'pelvis') });
    let before = framesNow();
    const worst = { chest: 0, pelvis: 0 };
    for (let tick = 0; tick < TICKS; tick++) {
      simulation.step({ forward: PACES.walk, turn: 0 }, TICK);
      const now = framesNow();
      for (const part of ['chest', 'pelvis'] as const) worst[part] = Math.max(worst[part], degreesBetween(before[part].right, now[part].right), degreesBetween(before[part].up, now[part].up));
      before = now;
    }
    for (const part of ['chest', 'pelvis'] as const) assert.ok(worst[part] < MOST_TURNED[part], `${part} turned ${worst[part].toFixed(1)}° in one frame`);
  });
}
