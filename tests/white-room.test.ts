import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FigureShape, RoomShot, WhiteRoomPass } from '../src/engine/gpu/index.ts';
import { distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { FIRST_HOME, PLANET, sunDirection } from '../src/engine/world/index.ts';
import { createEntrance, ENTRANCE } from '../src/app/entrance.ts';
import { createFollowCamera } from '../src/app/follow-camera.ts';
import type { Controls, Input } from '../src/app/input.ts';
import { createRoomScene } from '../src/app/room-scene.ts';
import { createWornBody } from '../src/app/worn-body.ts';
import { createHeadingLatch, STILL } from '../src/app/steering.ts';
import { createViewHeading } from '../src/app/view-heading.ts';
import { createWhiteRoom, OPEN_SIGHT } from '../src/app/white-room.ts';

const LOOK = { aside: 0.22, up: 0.11 };
const entranceHere = (): ReturnType<typeof createEntrance> => createEntrance(scale(FIRST_HOME, PLANET.radius), sunDirection(0), LOOK);

function roomWith(isReady: () => boolean): ReturnType<typeof createWhiteRoom> {
  const pass: WhiteRoomPass = { isReady: () => true, canShowBeing: isReady, welcome: () => {}, draw: () => {}, close: () => {} };
  return createWhiteRoom(pass, entranceHere(), createWornBody());
}

const shotOf = (room: ReturnType<typeof createWhiteRoom>): RoomShot => {
  const { position } = room.simulation.walker();
  const eye: Vec3 = [position[0] * 1.01, position[1] * 1.01, position[2] * 1.01 + 3];
  return room.shot({ eye, target: position, up: normalize(position), fieldOfView: 1 }, room.simulation.body(), 1.6, 1);
};

test('a held key moves the being only once it has arrived, and the picture never jumps when control is handed over', () => {
  const entrance = entranceHere();
  const shots: RoomShot[] = [];
  const pass: WhiteRoomPass = { isReady: () => true, canShowBeing: () => true, welcome: () => {}, draw: (_encoder, _output, shot) => shots.push(shot), close: () => {} };
  const room = createWhiteRoom(pass, entrance, createWornBody());
  let looks = { orbit: 1, pitch: 0.5, zoom: 1 };
  const input = {
    looks: () => looks,
    lookTo: (orbit: number, up: number) => (looks = { ...looks, orbit, pitch: -up }),
    settlePitch: () => {},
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

function walkedIn(look = LOOK): { readonly entrance: ReturnType<typeof createEntrance>; readonly room: ReturnType<typeof createWhiteRoom>; readonly seconds: number } {
  const entrance = createEntrance(scale(FIRST_HOME, PLANET.radius), sunDirection(0), look);
  const pass: WhiteRoomPass = { isReady: () => true, canShowBeing: () => true, welcome: () => {}, draw: () => {}, close: () => {} };
  const room = createWhiteRoom(pass, entrance, createWornBody());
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

test('the floor becomes one level plane where the being stands, without a step under its feet, and has no sea', () => {
  const room = roomWith(() => true);
  const { position } = room.simulation.walker();
  room.follow(position);
  room.levelFloor();
  const [x, y, z, through] = room.floor();
  const onFloor = (away: Vec3): Vec3 => {
    const there = sub(position, away);
    return scale(normalize(there), room.simulation.ground.under(there).radius);
  };
  assert.ok(distanceBetween(onFloor([0, 0, 0]), position) < 1e-6);
  [[30, 0, 0], [0, 25, -10]].forEach((away) => assert.ok(Math.abs(dot(onFloor(away as unknown as Vec3), [x, y, z]) - through) < 1e-6));
  assert.equal(room.simulation.nearestWater(), null);
});

test('the room is handed the shape of the being it welcomes', () => {
  const welcomed: FigureShape[] = [];
  const pass: WhiteRoomPass = { isReady: () => true, canShowBeing: () => true, welcome: (shape) => welcomed.push(shape), draw: () => {}, close: () => {} };
  const shape = { boneCount: 3 } as FigureShape;
  createWhiteRoom(pass, entranceHere(), createWornBody()).welcome(shape);
  assert.deepEqual(welcomed, [shape]);
});
