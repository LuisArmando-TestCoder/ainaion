import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, normalize, scale, sub } from '../src/engine/math/vec3.ts';
import { FAR_PLAIN, rootSpace } from '../src/engine/world/index.ts';
import { GORGE } from '../src/engine/world/roots/gorge.ts';
import type { Spot } from '../src/engine/world/roots/root-plan.ts';
import { clearedOfDistance, hazeBetween, isHiddenByHaze, RIFT_HAZE } from '../src/engine/world/roots/rift-haze.ts';
import { SHADERS } from '../verify/shader-sources.ts';

const covers = (eye: Spot, there: Spot): number => 1 - Math.exp(-hazeBetween(eye, there));
const EYES: readonly Spot[] = [[0, 5, 10], [-115, 70, 177], [50, 100, 235], [35, -110, 78]];
const TURNS = Array.from({ length: 24 }, (_, turn) => (turn * Math.PI) / 12);

test('in the rift the near roots are clear and the far side is sunken in haze', () => {
  for (const [x, y, z] of EYES) {
    assert.ok(covers([x, y, z], [x, y, z + 12]) < 0.08);
    assert.ok(covers([x, y, z], [x, y, z + 110]) > 0.7);
    assert.ok(covers([x, y, z], [x, y, z + 230]) > 0.96);
  }
});

test('straight up from the rift the sky stays open', () => {
  for (const [x, , z] of EYES) assert.ok(covers([x, 40, z], [x + 20, 400, z]) < 0.1);
});

test('no haze of the rift lies over the plain', () => {
  for (const z of [-300, 0, 400]) assert.equal(hazeBetween([200, FAR_PLAIN + 2, z], [-200, FAR_PLAIN + 1, z + 60]), 0);
});

test('stone is left out only where the haze covers every part of it', () => {
  const radius = 14;
  const unseen = 1 - Math.exp(-RIFT_HAZE.hidesFrom / (1 - RIFT_HAZE.uneven));
  let hidden = 0;
  for (const eye of EYES) for (const turn of TURNS) for (const metres of [90, 170, 260, 420]) for (const up of [-120, -40, 40, 110, 165]) {
    const centre: Spot = [eye[0] + metres * Math.cos(turn), up, eye[2] + metres * Math.sin(turn)];
    if (!isHiddenByHaze(eye, centre, radius)) continue;
    hidden += 1;
    for (const around of TURNS) for (const lift of [-1, -0.6, 0, 0.6, 1]) {
      const wide = radius * Math.sqrt(1 - lift * lift);
      const part: Spot = [centre[0] + wide * Math.cos(around), centre[1] + radius * lift, centre[2] + wide * Math.sin(around)];
      assert.ok(1 - Math.exp(-hazeBetween(eye, part)) >= unseen - 1e-9, `${centre.join()} shows from ${eye.join()}`);
    }
  }
  assert.ok(hidden > 300);
});

const FROM_ABOVE: readonly Spot[] = [[0, 190, -60], [40, 176, 20], [-60, 200, 120], [20, 230, 0], [0, 172, 250], [95, 600, -90]];

test('from over the rim the whole rift keeps its shape, however far down and away it lies, and none of its stone is left out', () => {
  for (const eye of FROM_ABOVE) for (const turn of TURNS) for (const metres of [30, 120, 260, 420]) for (const up of [-145, -80, 0, 110]) {
    const there: Spot = [eye[0] + metres * Math.cos(turn), up, eye[2] + metres * Math.sin(turn)];
    assert.ok(!isHiddenByHaze(eye, there, 14));
    assert.ok(Math.exp(-hazeBetween(eye, there) * (1 + RIFT_HAZE.uneven)) > 0.3, `${there.map(Math.round).join()} is lost from ${eye.join()}`);
  }
});

test('the rift closes in little by little as eyes sink into it, and opens the same way as they rise', () => {
  let last = covers([0, 176, 0], [40, 116, 100]);
  for (let y = 175; y > 130; y -= 1) {
    const covered = covers([0, y, 0], [40, y - 60, 100]);
    assert.ok(covered >= last - 0.02 && covered - last < 0.12, `${last.toFixed(2)} to ${covered.toFixed(2)} at ${y}`);
    last = covered;
  }
});

test('where hidden stone is not drawn, the haze over the emptiness covers it', () => {
  const space = rootSpace({ foot: scale([0, 1, 0], 4767), inward: [0, 0, 1] });
  const unseen = 1 - Math.exp(-RIFT_HAZE.hidesFrom / (1 - RIFT_HAZE.uneven));
  for (const eye of EYES) for (const turn of TURNS) for (const metres of [120, 170, 260, 420]) for (const up of [-120, -80, -40, 0, 40, 110]) {
    const centre: Spot = [eye[0] + metres * Math.cos(turn), up, eye[2] + metres * Math.sin(turn)];
    if (!isHiddenByHaze(eye, centre, 14)) continue;
    const from = space.worldOf(eye);
    const emptiness = space.localOf(add(from, scale(normalize(sub(space.worldOf(centre), from)), RIFT_HAZE.emptyFrom)));
    assert.ok(covers(eye, emptiness) >= unseen, `a hole shows toward ${centre.join()} from ${eye.join()}: ${covers(eye, emptiness).toFixed(3)}`);
  }
});

test('the picture reckons the haze over emptiness past the shell of the land, which the eye looks through from above', () => {
  for (const name of ['root mist', 'closing root mist']) {
    const air = SHADERS[name]!;
    assert.match(air, new RegExp(`var metres = max\\(${RIFT_HAZE.emptyFrom}(\\.0+)?, toLand\\);`));
    assert.match(air, /riftHaze\(local, way, hazeBefore\(local\)\)/);
  }
});

test('nothing far keeps a shape in the haze, neither along the floor nor up the walls, nor where a bridge rises out of it', () => {
  const LEAST_SEEN = 1 / 100;
  const floor: Spot = [0, -145, 60];
  for (const eye of [...EYES, floor]) for (const turn of TURNS) for (const lift of [-0.2, 0, 0.2, 0.45]) {
    const there: Spot = [eye[0] + 140 * Math.cos(turn), Math.max(eye[1] + 140 * lift, floor[1]), eye[2] + 140 * Math.sin(turn)];
    const seen = Math.exp(-hazeBetween(eye, there) * (1 - RIFT_HAZE.uneven));
    assert.ok(seen < LEAST_SEEN, `${(seen * 100).toFixed(1)} % of ${there.map(Math.round).join()} shows from ${eye.join()}`);
  }
});

test('eyes sunken in the rift see its haze alone, and over the plain the haze of distance is whole again', () => {
  for (const eye of [...EYES, [0, -145, 60] as Spot]) assert.equal(clearedOfDistance(eye).aroundEyes, 1);
  for (const eye of [[0, GORGE.rim + 2, 0], [400, GORGE.rim, 0]] as const) assert.equal(clearedOfDistance(eye).aroundEyes, 0);
});

test('from over the rim too, the haze of distance stays off what is sunken in the rift, and off nothing elsewhere', () => {
  assert.equal(clearedOfDistance([40, GORGE.rim + 8, 20]).share, 1);
  assert.equal(clearedOfDistance([400, GORGE.rim, 0]).share, 0);
  assert.match(SHADERS.grade!, /mix\(overStone, thick, lens\.cleared\.z/);
});

test('the shafts of sun are swallowed with the distance they stand in, so they show no shape through the haze', () => {
  for (const name of ['root mist', 'closing root mist']) assert.match(SHADERS[name]!, /sunInGorge\(p\)[^;]*exp\(-hazeBefore\(p\)\)/);
});
