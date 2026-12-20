import { add, cross, mix, normalize, rotateAround, scale, type Vec3 } from '../engine/math/vec3.ts';
import { nearestCell } from '../engine/world/hex-planet.ts';
import { topSurface, type Planet } from '../engine/world/planet.ts';

export interface CameraPose {
  readonly eye: Vec3;
  readonly target: Vec3;
  readonly up: Vec3;
}

export interface FollowCamera {
  readonly update: (walker: Vec3, forward: Vec3, yaw: number, zoom: number, seconds: number) => void;
  readonly snapZoom: (zoom: number) => void;
  readonly pose: () => CameraPose;
}

const DISTANCE = 7;
const TARGET_HEIGHT = 1.3;
const CLEARANCE = 0.8;
const FOLLOW_RATE = 2.2;
const ZOOM_RATE = 0.9;
export const SPACE_ZOOM = 70;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}

export function createFollowCamera(planet: Planet, startZoom: number): FollowCamera {
  let yaw = 0;
  let zoom = startZoom;
  let head: Vec3 | undefined;
  let cell = 0;
  let current: CameraPose = { eye: [0, 0, 500], target: [0, 0, 0], up: [0, 1, 0] };

  const place = (walker: Vec3, forward: Vec3): CameraPose => {
    const up = normalize(walker);
    const space = smoothstep(2, 40, zoom);
    const pitch = 0.14 + space * 1.25;
    const back = scale(rotateAround(forward, up, yaw), -1);
    const offset = normalize(add(scale(back, Math.cos(pitch)), scale(up, Math.sin(pitch))));
    const focus = mix(head ?? walker, [0, 0, 0], space);
    let eye = add(focus, scale(offset, DISTANCE * zoom));
    const radius = Math.hypot(...eye);
    cell = nearestCell(planet.grid, normalize(eye), cell);
    const floor = topSurface(planet, cell) + CLEARANCE;
    if (radius < floor) eye = scale(normalize(eye), floor);
    const side = cross(forward, up);
    return { eye, target: focus, up: normalize(mix(up, normalize(cross(up, side)), space)) };
  };

  return {
    update: (walker, forward, desiredYaw, desiredZoom, seconds) => {
      const blend = 1 - Math.exp(-FOLLOW_RATE * seconds);
      yaw += Math.atan2(Math.sin(desiredYaw - yaw), Math.cos(desiredYaw - yaw)) * blend;
      zoom += (desiredZoom - zoom) * (1 - Math.exp(-ZOOM_RATE * seconds));
      const goal = add(walker, scale(normalize(walker), TARGET_HEIGHT));
      head = head ? mix(head, goal, Math.min(1, blend * 3)) : goal;
      current = place(walker, forward);
    },
    snapZoom: (value) => {
      zoom = value;
    },
    pose: () => current,
  };
}
