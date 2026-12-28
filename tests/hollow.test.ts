import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/patience.ts';
import { skinPatchPatiently } from '../src/engine/mesh/roots/root-mesh.ts';
import { STEP_UP } from '../src/engine/physics/walker.ts';
import { hollowBeside, layRootGround, planRoots, ROOT_GROUND, shapeRoots, type Spot } from '../src/engine/world/index.ts';

const plan = planRoots();
const PACE = 0.4;

for (const [name, wish] of Object.entries({
  'a small room': { from: 0.3, to: 0.42, side: 1, radius: 4, tall: 4.5 },
  'a great room': { from: 0.55, to: 0.72, side: -1, radius: 9, tall: 8 },
} as const)) {
  test(`${name} can be entered from the root, holds its size, and leads back out farther along`, () => {
    const hollow = hollowBeside(plan.way, wish);
    const { door, heart, exit, radius } = hollow;
    const whole = shapeRoots({ ...plan, hollows: [hollow] });
    const reach = Math.max(...[door, exit].map((end) => Math.hypot(...end.map((metres, axis) => metres - heart[axis]!)))) + 9;
    const bounds = { min: heart.map((metres) => metres - reach) as unknown as Spot, max: heart.map((metres) => metres + reach) as unknown as Spot };
    const ground = layRootGround(hurried(skinPatchPatiently({ ...whole, bounds })));
    const levelAt = ([x, y, z]: Spot): number => ground.topUnder(x, z, y, 1)!;
    const reached = new Map([[`${Math.round(door[0] / PACE)},${Math.round(door[2] / PACE)}`, levelAt(door)]]);
    const queue = [...reached.keys()];
    for (let key = queue.pop(); key; key = queue.pop()) {
      const [i, k] = key.split(',').map(Number) as [number, number];
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const [x, z, next] = [(i + di) * PACE, (k + dk) * PACE, `${i + di},${k + dk}`];
        const inside = Math.hypot(x - heart[0], z - heart[2]) < reach - 7;
        const top = ground.topUnder(x, z, reached.get(key)!, ROOT_GROUND.headroom);
        const isRoofed = top !== undefined && ground.roofOver(x, z, top + 0.1) < top + 12;
        const isByDoors = [door, exit].some((end) => Math.hypot(x - end[0], z - end[2]) < 4);
        if (reached.has(next) || !inside || top === undefined || !(isRoofed || isByDoors) || Math.abs(top - reached.get(key)!) > STEP_UP) continue;
        reached.set(next, top);
        queue.push(next);
      }
    }
    const isReached = (at: Spot): boolean => [...reached].some(([key, level]) => Math.hypot(...key.split(',').map((place, axis) => Number(place) * PACE - at[axis * 2]!)) < 0.8 && Math.abs(level - at[1]) < 1.2);
    assert.ok(isReached(heart), `the middle of the room at ${heart.map(Math.round).join()} is not among ${reached.size} places, the nearest ${Math.min(...[...reached.keys()].map((key) => Math.hypot(...key.split(',').map((place, axis) => Number(place) * PACE - heart[axis * 2]!)))).toFixed(1)} m away`);
    assert.ok(isReached(exit), 'the way back out is not reached');
    for (let turn = 0; turn < 12; turn++) {
      const [x, z] = [heart[0] + Math.sin(turn / 2) * radius * 0.7, heart[2] + Math.cos(turn / 2) * radius * 0.7];
      const level = ground.topUnder(x, z, heart[1], 1)!;
      assert.ok(Math.abs(level - heart[1]) < 1, `the floor lies at ${level}, not ${heart[1]}`);
      assert.ok(ground.roofOver(x, z, level + 0.1) - level > 2.4, 'one can stand up everywhere in it');
    }
  });
}

test('the stone away from the hollows is left as it was', () => {
  const roundRooms = 45;
  let compared = 0;
  const [bare, whole] = [shapeRoots({ ...plan, hollows: [] }), shapeRoots()];
  for (let step = 0; step < 400; step++) {
    const at: Spot = [((step * 37) % 200) - 100, -((step * 13) % 150), (step * 7) % 330];
    if (plan.hollows.some(({ heart }) => Math.hypot(...heart.map((metres, axis) => metres - at[axis]!)) < roundRooms)) continue;
    assert.equal(bare.stone(...at), whole.stone(...at));
    compared += 1;
  }
  assert.ok(compared > 200, `${compared} spots`);
});
