import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FigureShape, PassName, RoomShot, WhiteRoomPass } from '../src/engine/gpu/index.ts';
import { distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { carriedSelf, createSimulation } from '../src/engine/physics/index.ts';
import { FIRST_HOME, floorSpread, PLANET, skySpread, sunDirection, turnsAt, WHITE_ROOM_OPENS } from '../src/engine/world/index.ts';
import { createEntrance, ENTRANCE } from '../src/app/entrance.ts';
import { createOpening, leanLeft, OPENING } from '../src/app/opening.ts';
import { createFollowCamera } from '../src/app/follow-camera.ts';
import type { Controls, Input } from '../src/app/input.ts';
import { createRoomScene } from '../src/app/room-scene.ts';
import { createHeadingLatch, STILL } from '../src/app/steering.ts';
import { createViewHeading } from '../src/app/view-heading.ts';
import { createWhiteRoom, OPEN_SIGHT, passageBetween } from '../src/app/white-room.ts';

const LOOK = { aside: 0.22, up: 0.11 };
const entranceHere = (): ReturnType<typeof createEntrance> => createEntrance(scale(FIRST_HOME, PLANET.radius), sunDirection(0), LOOK);

function roomWith(isReady: () => boolean): ReturnType<typeof createWhiteRoom> {
  const pass: WhiteRoomPass = { isReady: () => true, canShowBeing: isReady, welcome: () => {}, draw: () => {}, close: () => {} };
  return createWhiteRoom(pass, entranceHere());
}

const shotOf = (room: ReturnType<typeof createWhiteRoom>): RoomShot => {
  const { position } = room.simulation.walker();
  const eye: Vec3 = [position[0] * 1.01, position[1] * 1.01, position[2] * 1.01 + 3];
  return room.shot({ eye, target: position, up: normalize(position), fieldOfView: 1 }, room.simulation.body(), 1.6, 1);
};

test('the opening begins at the feet of the being, spreads to the horizon, and only then climbs the sky', () => {
  const floor = Array.from({ length: 200 }, (_, metres) => turnsAt(floorSpread(metres), 0));
  const sky = Array.from({ length: 50 }, (_, step) => turnsAt(skySpread(step / 49), 0));
  const inOrder = [...floor, ...sky];
  assert.ok(turnsAt(floorSpread(0.4), 0) < 0.2);
  inOrder.slice(1).forEach((turn, index) => assert.ok(turn >= inOrder[index]!));
  assert.ok(sky.at(-1)! > floor.at(-1)!);
});

test('a held key moves the being only once it has arrived, and the picture never jumps when control is handed over', () => {
  const entrance = entranceHere();
  const shots: RoomShot[] = [];
  const pass: WhiteRoomPass = { isReady: () => true, canShowBeing: () => true, welcome: () => {}, draw: (_encoder, _output, shot) => shots.push(shot), close: () => {} };
  const room = createWhiteRoom(pass, entrance);
  let looks = { orbit: 1, pitch: 0.5, zoom: 1 };
  const input = {
    looks: () => looks,
    lookTo: (orbit: number, up: number) => (looks = { ...looks, orbit, pitch: -up }),
    read: () => ({ move: { ...STILL, ahead: 1, walking: true }, looking: false }) as Controls,
  } as unknown as Input;
  const device = { createCommandEncoder: () => ({ finish: () => ({}) }), queue: { submit: () => {} } } as unknown as GPUDevice;
  const scene = createRoomScene(device, pass, room, entrance, { input, camera: createFollowCamera(OPEN_SIGHT, 1), view: createViewHeading(entrance.facing), latch: createHeadingLatch() });
  let arrivedAt: Vec3 | undefined;
  for (let step = 0; step < 600; step++) {
    scene.step(1 / 60);
    scene.draw({ width: 16, height: 9 } as GPUTexture, 1);
    if (scene.isBeingSteered()) arrivedAt ??= room.simulation.walker().position;
  }
  assert.ok(arrivedAt && distanceBetween(arrivedAt, entrance.mark) < 0.4);
  assert.ok(distanceBetween(room.simulation.walker().position, entrance.mark) > 1);
  shots.slice(1).forEach(({ camera, viewProjection }, index) => {
    assert.ok(distanceBetween(camera, shots[index]!.camera) < 0.04);
    assert.ok(Math.abs(viewProjection[2]! - shots[index]!.viewProjection[2]!) < 0.05);
  });
});

test('every tile has turned before the room is gone', () => {
  assert.ok(turnsAt(skySpread(1), 1) + WHITE_ROOM_OPENS.turning <= WHITE_ROOM_OPENS.within + 1e-9);
});

function walkedIn(look = LOOK): { readonly entrance: ReturnType<typeof createEntrance>; readonly room: ReturnType<typeof createWhiteRoom>; readonly seconds: number } {
  const entrance = createEntrance(scale(FIRST_HOME, PLANET.radius), sunDirection(0), look);
  const pass: WhiteRoomPass = { isReady: () => true, canShowBeing: () => true, welcome: () => {}, draw: () => {}, close: () => {} };
  const room = createWhiteRoom(pass, entrance);
  let seconds = 0;
  while (!entrance.isOver() && seconds < 30) {
    room.simulation.step(entrance.intent(room.simulation.walker()), 1 / 60);
    entrance.step(room.simulation.walker(), 1 / 60);
    seconds += 1 / 60;
  }
  return { entrance, room, seconds };
}

[LOOK, { aside: -0.75, up: 0 }].forEach((look) => test(`the being walks in and comes to stand on its mark, facing the way the world wants, looking ${look.aside} aside`, () => {
  const { entrance, room, seconds } = walkedIn(look);
  const { position, forward } = room.simulation.walker();
  assert.ok(seconds > 4 && seconds < 9, `${seconds} s`);
  assert.ok(distanceBetween(position, entrance.mark) < 0.4, `${distanceBetween(position, entrance.mark)} m from the mark`);
  assert.ok(dot(forward, entrance.facing) > 0.97, `${dot(forward, entrance.facing)}`);
}));

test('the camera first looks down at the empty point and ends in exactly the pose it will follow with', () => {
  const { entrance } = walkedIn();
  const up = normalize(entrance.mark);
  const eye: Vec3 = sub(entrance.mark, sub(scale(entrance.setsOut, 6), scale(up, 1.8)));
  const pose = { eye, target: sub(entrance.mark, scale(up, -1.8)), up, fieldOfView: 0.8 };
  const lift = (being: Vec3): number => {
    const { target } = entrance.seen(pose, being);
    return Math.asin(dot(normalize(sub(target, eye)), up));
  };
  assert.ok(Math.abs(lift(entrance.mark) - lift(entrance.start) - ENTRANCE.gazesDown) < 1e-6);
  assert.ok(distanceBetween(entrance.seen(pose, entrance.mark).target, pose.target) < 1e-9);
});

test('the tiles stay fixed to the ground it walks on', () => {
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
  createWhiteRoom(pass, entranceHere()).welcome(shape);
  assert.deepEqual(welcomed, [shape]);
});
