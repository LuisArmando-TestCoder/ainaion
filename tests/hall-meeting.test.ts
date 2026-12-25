/** @central The Wendigo in the farthest white hall: it rises only between the being and whoever waits, only when that is what the camera sees, and its door leads to level, open ground before the tree in the great temple. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAVE_PLAY } from '../src/app/caves/cave-play.ts';
import { createHallMeeting, HALL_MEETING, type HallScene, marksBetween } from '../src/app/hall-meeting.ts';
import { type Door, type Guest, MONSTER } from '../src/engine/life/index.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { buildPlanet, FAR_HALL, GALLERY, PLANET, PORTAL, revealingTreeOf, templeOn, templeTopAt, treeGateOf, WORLD_SEED } from '../src/engine/world/index.ts';

const being: Vec3 = [0, 3200, 0];
const waiting: Vec3 = [0, 3200, 18];
const scene: HallScene = { being, eye: [0, 3202, -4], toward: [0, 0, 1], isInHalls: true, waiting, host: { errand: 'roam', door: null } };
const spot = { ground: waiting, facing: [0, 0, -1] as Vec3 };
const doorAt = (openness: number): Door => ({ here: spot, there: spot, openness });

test('it rises between the two, a step aside so the being does not hide it, opens its door on the line the being walks, with room for the door before whoever waits', () => {
  const { rises, opens } = marksBetween(scene)!;
  const [aside, , along] = sub(rises, being);
  assert.equal(along, 18 - HALL_MEETING.risesBeforeOther);
  assert.equal(Math.abs(aside), HALL_MEETING.risesAside);
  assert.deepEqual(opens, [0, 3200, 18 - HALL_MEETING.opensBeforeOther]);
});

test('everything happens inside the farthest hall, under a ceiling above its door', () => {
  const { seenWithin, risesAside } = HALL_MEETING;
  const waitsAt = FAR_HALL.to - CAVE_PLAY.littleFromWall;
  assert.ok(waitsAt < FAR_HALL.to - 2 && waitsAt - seenWithin > FAR_HALL.from + GALLERY.cell);
  assert.ok(risesAside + PORTAL.width < FAR_HALL.width / 2);
  assert.ok(FAR_HALL.height > PORTAL.height + 1);
});

test('it does not rise behind the camera, from too far, from too near, outside the halls, or when nobody waits', () => {
  assert.equal(marksBetween({ ...scene, toward: [0, 0, -1] }), null);
  assert.equal(marksBetween({ ...scene, waiting: [0, 3200, 25] }), null);
  assert.equal(marksBetween({ ...scene, waiting: [0, 3200, 8] }), null);
  assert.equal(marksBetween({ ...scene, isInHalls: false }), null);
  assert.equal(marksBetween({ ...scene, waiting: null }), null);
});

test('it is raised once, makes the friend when the door stands open, and lets go when it walks on', () => {
  const raised: (() => Guest | undefined)[] = [];
  let friends = 0;
  let isClear = false;
  const meeting = createHallMeeting({ gate: spot, isClear: () => isClear, raiseHost: (_, guest) => void raised.push(guest), befriend: () => void (friends += 1) });
  meeting.step(scene);
  assert.equal(raised.length, 0, 'it rose behind a wall');
  isClear = true;
  meeting.step(scene);
  meeting.step({ ...scene, host: { errand: 'rise', door: null } });
  meeting.step({ ...scene, host: { errand: 'summon', door: doorAt(0.4) } });
  assert.deepEqual([raised.length, friends], [1, 0]);
  assert.deepEqual(raised[0]!(), { gate: spot, isThrough: false, leadsBy: [0, 3200, 13] });
  meeting.step({ ...scene, host: { errand: 'close', door: doorAt(1) } });
  assert.equal(friends, 1);
  meeting.step({ ...scene, isInHalls: false, waiting: null, host: { errand: 'close', door: doorAt(1) } });
  assert.equal(raised[0]!()!.isThrough, true);
  meeting.step({ ...scene, isInHalls: false, waiting: null, host: { errand: 'roam', door: null } });
  assert.equal(raised[0]!(), undefined);
  assert.equal(meeting.isOn(), false);
});

test('there is level floor where the Wendigo stands aside after he came through, out of the line from the door to the tree', () => {
  const temple = templeOn(buildPlanet(WORLD_SEED))!;
  const { ground, facing } = treeGateOf(temple);
  const aside = cross(normalize(ground), facing);
  for (let share = 0; share <= 1; share += 0.1) {
    const point = add(ground, scale(add(scale(facing, MONSTER.leavesMetres), scale(aside, MONSTER.leavesAside)), share));
    const step = templeTopAt(temple, normalize(point)) - length(ground);
    assert.ok(Math.abs(step) < 0.1, `${step.toFixed(2)} m of step on the way aside`);
  }
});

test('the door stands on the open court of the great temple and looks at the pink tree', () => {
  const temple = templeOn(buildPlanet(WORLD_SEED))!;
  const { ground, facing } = treeGateOf(temple);
  const { at } = revealingTreeOf(temple);
  const up = normalize(ground);
  assert.ok(dot(normalize(sub(at, ground)), facing) > 0.99);
  assert.ok(distanceBetween(at, ground) > 10 && distanceBetween(at, ground) < 16);
  const aside = cross(up, facing);
  for (let ahead = 0; ahead <= 8; ahead += 0.5) {
    for (const across of [-PORTAL.width / 2, 0, PORTAL.width / 2]) {
      const point = add(ground, add(scale(facing, ahead), scale(aside, across)));
      const step = templeTopAt(temple, normalize(point)) - length(ground);
      assert.ok(Math.abs(step) < 0.1, `${step.toFixed(2)} m of step ${ahead} m past the door`);
    }
  }
  assert.ok(length(ground) > PLANET.radius);
});
