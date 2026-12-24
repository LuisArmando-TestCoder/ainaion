import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FigureShape, PassName, RoomShot, WhiteRoomPass } from '../src/engine/gpu/index.ts';
import { distanceBetween, dot, normalize, type Vec3 } from '../src/engine/math/index.ts';
import { carriedSelf, createSimulation } from '../src/engine/physics/index.ts';
import { FIGURE_GLITCH, FIRST_HOME, PLANET, presenceAt, sunDirection, tearAt, tilesOfRoom, turnsAt, unfoldedMetres, WHITE_ROOM, WHITE_ROOM_OPENS } from '../src/engine/world/index.ts';
import { createOpening, leanLeft, OPENING } from '../src/app/opening.ts';
import { createWhiteRoom, passageBetween } from '../src/app/white-room.ts';

const tiles = tilesOfRoom();
const turnedBy = (seconds: number): readonly Vec3[] => tiles.filter((tile) => turnsAt(unfoldedMetres(tile), 0.5) <= seconds);

function roomWith(isReady: () => boolean): ReturnType<typeof createWhiteRoom> {
  const pass: WhiteRoomPass = { isReady: () => true, canShowBeing: isReady, welcome: () => {}, draw: () => {}, close: () => {} };
  return createWhiteRoom(pass, sunDirection(0));
}

const shotOf = (room: ReturnType<typeof createWhiteRoom>): RoomShot => {
  const { position } = room.simulation.walker();
  const eye: Vec3 = [position[0] * 1.01, position[1] * 1.01, position[2] * 1.01 + 3];
  return room.shot({ eye, target: position, up: normalize(position), fieldOfView: 1 }, room.simulation.body(), 1.6, 1);
};

test('the opening begins at the feet of the being and spreads outward', () => {
  const nearestFirst = [...tiles].filter(([, y]) => y === 0).sort((a, b) => Math.hypot(a[0], a[2]) - Math.hypot(b[0], b[2]));
  const turns = nearestFirst.map((tile) => turnsAt(unfoldedMetres(tile), 0));
  assert.ok(turns[0]! < 0.35);
  turns.slice(1).forEach((turn, index) => assert.ok(turn >= turns[index]!));
});

test('the floor opens before the walls, and the walls before the ceiling', () => {
  const mean = (of: (tile: Vec3) => boolean): number => {
    const chosen = tiles.filter(of).map((tile) => turnsAt(unfoldedMetres(tile), 0.5));
    return chosen.reduce((sum, turn) => sum + turn, 0) / chosen.length;
  };
  const [floor, walls, ceiling] = [mean(([, y]) => y === 0), mean(([, y]) => y > 0 && y < WHITE_ROOM.height), mean(([, y]) => y === WHITE_ROOM.height)];
  assert.ok(floor < walls && walls < ceiling);
});

test('every tile has turned before the room is gone', () => {
  assert.equal(tiles.every((tile) => turnsAt(unfoldedMetres(tile), 1) + WHITE_ROOM_OPENS.turning <= WHITE_ROOM_OPENS.within + 1e-9), true);
  assert.ok(turnedBy(0.6).length < tiles.length / 4);
});

test('the being comes in jumps, drops out on the way, and ends whole and still', () => {
  const beats = Array.from({ length: Math.ceil(FIGURE_GLITCH.within * FIGURE_GLITCH.beatsPerSecond) }, (_, beat) => presenceAt((beat + 0.5) / FIGURE_GLITCH.beatsPerSecond));
  assert.equal(presenceAt(0), 0);
  assert.ok(beats.slice(1).some((presence, beat) => presence < beats[beat]!));
  assert.equal(presenceAt(FIGURE_GLITCH.within), 1);
  assert.equal(tearAt(FIGURE_GLITCH.within + 0.1), 0);
});

test('the whole being tears again now and then, but only for a moment', () => {
  const watched = Array.from({ length: 6000 }, (_, step) => tearAt(FIGURE_GLITCH.within + step / 600));
  const torn = watched.filter((tear) => tear > 0).length / watched.length;
  assert.ok(torn > 0.03 && torn < 0.12);
});

test('the being glitches in only once its model can be drawn', () => {
  let isReady = false;
  const room = roomWith(() => isReady);
  room.step(5);
  assert.equal(room.isWhole(), false);
  assert.equal(shotOf(room).being.presence, 0);
  isReady = true;
  room.step(0.1);
  room.step(FIGURE_GLITCH.within);
  assert.equal(room.isWhole(), true);
});

test('the being can walk in the room, and the tiles stay fixed to the ground it walks on', () => {
  const room = roomWith(() => true);
  const start = room.simulation.walker().position;
  for (let step = 0; step < 120; step++) {
    room.simulation.step({ forward: 1, turn: 0 }, 1 / 60);
    room.follow(room.simulation.walker().position);
  }
  const { walked } = shotOf(room);
  assert.ok(walked[1] > 1);
  assert.ok(Math.abs(Math.hypot(...walked) - distanceBetween(start, room.simulation.walker().position)) < 0.05);
});

test('the wave waits until the finished world has been drawn a few times behind the tiles', () => {
  const room = roomWith(() => true);
  room.open({ point: (point) => point, direction: (direction) => direction });
  room.step(1);
  assert.equal(room.secondsOpen(), 0);
  for (let picture = 0; picture < 12; picture++) room.pictureShown();
  room.step(1);
  assert.equal(room.secondsOpen(), 1);
});

test('the way from the room into the world is rigid and lands the being where the world wants it', () => {
  const from = { at: [0, PLANET.radius, 0] as Vec3, facing: [1, 0, 0] as Vec3 };
  const at: Vec3 = [250, 100, -300];
  const passage = passageBetween(from, { at, facing: [0, 1, 0] });
  assert.ok(distanceBetween(passage.point(from.at), at) < 1e-9);
  assert.ok(Math.abs(dot(passage.direction([0, 1, 0]), normalize(at)) - 1) < 1e-9);
  const [a, b]: readonly [Vec3, Vec3] = [[3, PLANET.radius + 1, 2], [-1, PLANET.radius, 5]];
  assert.ok(Math.abs(distanceBetween(passage.point(a), passage.point(b)) - distanceBetween(a, b)) < 1e-9);
});

test('a being that walks into the world keeps its stride', () => {
  const floor = { under: () => ({ radius: PLANET.radius }) };
  const [room, world] = [createSimulation(floor, FIRST_HOME), createSimulation(floor, [0, 0, 1])];
  for (let step = 0; step < 60; step++) room.step({ forward: 1, turn: 0 }, 1 / 60);
  const to = world.walker();
  world.embody(carriedSelf(room.self(), passageBetween({ at: room.walker().position, facing: room.walker().forward }, { at: to.position, facing: to.forward })));
  assert.equal(world.walker().speed, room.walker().speed);
  assert.equal(world.walker().phase, room.walker().phase);
  assert.ok(distanceBetween(world.walker().position, to.position) < 1e-9);
  assert.ok(Math.abs(distanceBetween(world.body().head, world.body().toeL) - distanceBetween(room.body().head, room.body().toeL)) < 1e-9);
});

test('plants wait for the wave and for their own arrival, and trees come after the meadow', () => {
  const arrived = new Set<PassName>(['grass blades']);
  const opening = createOpening((name) => arrived.has(name));
  opening.step(OPENING.meadow.from / 2, 1);
  assert.equal(opening.shown().meadowMetres, 0);
  for (let step = 0; step < 600; step++) opening.step(9, 1 / 60);
  assert.ok(opening.shown().meadowMetres > PLANET.radius * 2);
  assert.equal(opening.shown().woodMetres, 0);
  assert.equal(opening.isComplete(), false);
  (['trees', 'rocks', 'tree shade'] as const).forEach((name) => arrived.add(name));
  for (let step = 0; step < 600; step++) opening.step(9, 1 / 60);
  assert.equal(opening.isComplete(), true);
});

test('the camera leans all the way to the opening view, without a jump', () => {
  assert.equal(leanLeft(0), 1);
  assert.equal(leanLeft(OPENING.leansWithin), 0);
  for (let seconds = 0; seconds < OPENING.leansWithin; seconds += 1 / 60) assert.ok(leanLeft(seconds) - leanLeft(seconds + 1 / 60) < 0.02);
});

test('the room is handed the shape of the being it welcomes', () => {
  const welcomed: FigureShape[] = [];
  const pass: WhiteRoomPass = { isReady: () => true, canShowBeing: () => true, welcome: (shape) => welcomed.push(shape), draw: () => {}, close: () => {} };
  const shape = { boneCount: 3 } as FigureShape;
  createWhiteRoom(pass, sunDirection(0)).welcome(shape);
  assert.deepEqual(welcomed, [shape]);
});
