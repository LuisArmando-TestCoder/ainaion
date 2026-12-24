/** @central The white room as the first scene: the being is steered and followed here by the very same input and camera that the world will use, so that nothing jumps when the world takes over. */
import { normalize, sub, type Vec3 } from '../engine/math/index.ts';
import type { WhiteRoomPass } from '../engine/gpu/index.ts';
import type { FollowCamera } from './follow-camera.ts';
import type { Input } from './input.ts';
import { between, type Snapshot } from './interpolation.ts';
import { type HeadingLatch, steerIntent } from './steering.ts';
import type { ViewHeading } from './view-heading.ts';
import { ROOM_ZOOM, type WhiteRoom } from './white-room.ts';

export interface Scene {
  readonly step: (seconds: number) => void;
  readonly draw: (output: GPUTexture, blend: number) => void;
}

export interface Guide {
  readonly input: Input;
  readonly camera: FollowCamera;
  readonly view: ViewHeading;
  readonly latch: HeadingLatch;
}

export interface RoomScene extends Scene {
  readonly heading: () => Vec3;
}

const RESTING_SPEED = 0.05;

export function createRoomScene(device: GPUDevice, pass: WhiteRoomPass, room: WhiteRoom, { input, camera, view, latch }: Guide): RoomScene {
  const { simulation } = room;
  let heading = simulation.walker().forward;
  const snapshot = (): Snapshot => ({ body: simulation.body(), hands: simulation.hands(), camera: camera.pose() });
  const follow = (seconds: number): void => {
    const { orbit, pitch, zoom } = input.looks();
    const walker = simulation.walker();
    camera.update(walker, { heading, yaw: orbit, pitch, zoom: Math.min(zoom, ROOM_ZOOM), resting: Math.abs(walker.speed) < RESTING_SPEED }, seconds);
  };
  follow(0);
  let previous = snapshot();
  return {
    heading: () => heading,
    step: (seconds) => {
      const controls = input.read(seconds);
      const seen = camera.pose();
      const cameraForward = sub(seen.target, seen.eye);
      previous = snapshot();
      const steerBy = latch.reference(controls.move, cameraForward, normalize(simulation.walker().position));
      simulation.step(steerIntent(controls.move, steerBy, simulation.walker()), seconds);
      const walker = simulation.walker();
      room.step(seconds);
      room.follow(walker.position);
      heading = view.step(walker, cameraForward, controls.looking, seconds);
      follow(seconds);
    },
    draw: (output, blend) => {
      const shown = between(previous, snapshot(), blend);
      const encoder = device.createCommandEncoder();
      pass.draw(encoder, output, room.shot(shown.camera, shown.body, output.width / output.height, blend));
      device.queue.submit([encoder.finish()]);
    },
  };
}
