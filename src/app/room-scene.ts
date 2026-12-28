/** @central The white room as the first scene: the being first walks in by itself, and from then on is steered and followed here by the very same input and camera that the world will use, so that nothing jumps when the world takes over. With a lead the player's keys do nothing, the lead moves the being, and the camera keeps the direction the player gave it, so that the being's back does not turn in front of whom it meets. */
import { headingOf } from '../engine/camera/index.ts';
import { normalize, sub, type Vec3 } from '../engine/math/index.ts';
import type { WhiteRoomPass } from '../engine/gpu/index.ts';
import type { Entrance } from './entrance.ts';
import type { WalkerIntent, WalkerState } from '../engine/physics/index.ts';
import type { FollowCamera } from './follow-camera.ts';
import type { Input } from './input.ts';
import { between, type Snapshot } from './interpolation.ts';
import { type HeadingLatch, steerIntent, STILL } from './steering.ts';
import { isMoving, type ViewHeading } from './view-heading.ts';
import { ROOM_ZOOM, type WhiteRoom } from './white-room.ts';

export interface Scene {
  readonly step: (seconds: number) => void;
  readonly draw: (output: GPUTexture, blend: number, detail?: number) => number | undefined;
}

export interface Guide {
  readonly input: Input;
  readonly camera: FollowCamera;
  readonly view: ViewHeading;
  readonly latch: HeadingLatch;
  readonly lead?: ((walker: WalkerState) => WalkerIntent) | undefined;
}

export interface RoomScene extends Scene {
  readonly heading: () => Vec3;
  readonly isBeingSteered: () => boolean;
}

const RESTING_SPEED = 0.05;

export function createRoomScene(device: GPUDevice, pass: WhiteRoomPass, room: WhiteRoom, entrance: Entrance, { input, camera, view, latch, lead }: Guide): RoomScene {
  const { simulation } = room;
  let heading = entrance.facing;
  let isBeingSteered = false;
  const snapshot = (): Snapshot => ({ body: room.body(), hands: simulation.hands(), camera: isBeingSteered ? camera.pose() : entrance.seen(camera.pose(), simulation.walker().position) });
  const awaited = { ...simulation.walker(), position: entrance.mark, forward: entrance.facing };
  const awaitBeing = (seconds: number): void => {
    camera.update(awaited, { heading, yaw: entrance.look.aside, pitch: -entrance.look.up, zoom: 1, resting: true }, seconds);
  };
  const follow = (seconds: number): void => {
    const { orbit, pitch, zoom } = input.looks();
    const walker = simulation.walker();
    camera.update(walker, { heading, yaw: orbit, pitch, zoom: Math.min(zoom, ROOM_ZOOM), resting: Math.abs(walker.speed) < RESTING_SPEED }, seconds);
  };
  const walkIn = (seconds: number): void => {
    if (room.isInhabited()) {
      simulation.step(entrance.intent(simulation.walker()), seconds);
      entrance.step(simulation.walker(), seconds);
    }
    awaitBeing(seconds);
    if (!entrance.isOver()) return;
    isBeingSteered = true;
    input.lookTo(entrance.look.aside, entrance.look.up);
  };
  const steer = (seconds: number): void => {
    const controls = input.read(seconds);
    const move = lead ? STILL : controls.move;
    const seen = camera.pose();
    const cameraForward = headingOf(sub(seen.target, seen.eye), seen.up, normalize(simulation.walker().position));
    const steerBy = latch.reference(move, cameraForward, normalize(simulation.walker().position));
    const walker = simulation.walker();
    simulation.step(lead ? lead(walker) : steerIntent(move, steerBy, walker), seconds);
    heading = view.step(simulation.walker(), cameraForward, controls.looking || lead !== undefined, seconds);
    follow(seconds);
    input.settlePitch(camera.reach(), isMoving(simulation.walker()), seconds);
  };
  awaitBeing(0);
  let previous = snapshot();
  return {
    heading: () => heading,
    isBeingSteered: () => isBeingSteered,
    step: (seconds) => {
      previous = snapshot();
      (isBeingSteered ? steer : walkIn)(seconds);
      room.step(seconds);
      room.follow(simulation.walker().position);
    },
    draw: (output, blend) => {
      const shown = between(previous, snapshot(), blend);
      room.pose(shown.body);
      const encoder = device.createCommandEncoder();
      pass.draw(encoder, output, room.shot(shown.camera, shown.body, output.width / output.height, blend));
      device.queue.submit([encoder.finish()]);
    },
  };
}
