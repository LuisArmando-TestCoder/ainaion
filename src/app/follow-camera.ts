import type { Vec3 } from '../engine/math/mat4.ts';
import type { Ground } from '../engine/physics/walker.ts';

export interface CameraPose {
  readonly eye: Vec3;
  readonly target: Vec3;
}

const DISTANCE = 8;
const PITCH = 0.12;
const TARGET_HEIGHT = 1.25;
const CLEARANCE = 0.7;
const FOLLOW_RATE = 2.5;

export interface FollowCamera {
  readonly update: (walker: Vec3, yaw: number, zoom: number, seconds: number) => void;
  readonly pose: () => CameraPose;
}

export function createFollowCamera(ground: Ground, start: Vec3, startYaw: number): FollowCamera {
  let yaw = startYaw;
  let target: Vec3 = [start[0], start[1] + TARGET_HEIGHT, start[2]];
  const place = (zoom: number): Vec3 => {
    const reach = DISTANCE * zoom;
    const x = target[0] - Math.sin(yaw) * reach * Math.cos(PITCH);
    const z = target[2] - Math.cos(yaw) * reach * Math.cos(PITCH);
    const y = Math.max(target[1] + reach * Math.sin(PITCH), ground(x, z) + CLEARANCE);
    return [x, y, z];
  };
  let eye = place(1);
  return {
    update: (walker, desiredYaw, zoom, seconds) => {
      const blend = 1 - Math.exp(-FOLLOW_RATE * seconds);
      yaw += Math.atan2(Math.sin(desiredYaw - yaw), Math.cos(desiredYaw - yaw)) * blend;
      const goal: Vec3 = [walker[0], walker[1] + TARGET_HEIGHT, walker[2]];
      target = [target[0] + (goal[0] - target[0]) * blend * 2, target[1] + (goal[1] - target[1]) * blend, target[2] + (goal[2] - target[2]) * blend * 2];
      eye = place(zoom);
    },
    pose: () => ({ eye, target }),
  };
}
