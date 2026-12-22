import { PLANET } from '../engine/world/terrain-params.ts';
import { CAMERA_PROFILES } from '../engine/camera/profiles.ts';
import { createCameraRig, type CameraPose } from '../engine/camera/rig.ts';
import { createCameraStack } from '../engine/camera/state-stack.ts';
import type { Vec3 } from '../engine/math/vec3.ts';
import type { WalkerState } from '../engine/physics/walker.ts';
import { clearFraction, type Planet } from '../engine/world/planet.ts';

export type { CameraPose };

export interface CameraIntent {
  readonly heading: Vec3;
  readonly yaw: number;
  readonly pitch: number;
  readonly zoom: number;
  readonly resting: boolean;
}

export interface FollowCamera {
  readonly update: (walker: WalkerState, intent: CameraIntent, seconds: number) => void;
  readonly snap: () => void;
  readonly carry: (through: (point: Vec3) => Vec3) => void;
  readonly aim: (eye: Vec3) => void;
  readonly pose: () => CameraPose;
  readonly states: () => readonly string[];
}

export const SPACE_ZOOM = PLANET.radius / 2;
const SPACE_ENTER_ZOOM = 12;
const AIRBORNE_SECONDS = 0.25;
const LANDING_SECONDS = 0.7;
const ZOOM_RATE = 0.9;
const FOOTSTEP_KICK = 0.012;
const LANDING_KICK_PER_SPEED = 0.03;

export function createFollowCamera(planet: Planet, startZoom: number): FollowCamera {
  const stack = createCameraStack('walk');
  const rig = createCameraRig();
  const occluder = (from: readonly [number, number, number], to: readonly [number, number, number]): number => clearFraction(planet, from, to);
  let zoom = startZoom;
  let airborne = 0;
  let landing = 0;
  let lastFallSpeed = 0;
  let lastPhase = 0;
  let settleNext = true;
  let current: CameraPose = { eye: [0, 0, 500], target: [0, 0, 0], up: [0, 1, 0], fieldOfView: CAMERA_PROFILES.walk.fieldOfView };

  const reactToBody = (walker: WalkerState, seconds: number): void => {
    airborne = walker.grounded ? 0 : airborne + seconds;
    if (walker.grounded && lastFallSpeed > 1) {
      landing = LANDING_SECONDS;
      rig.kick(lastFallSpeed * LANDING_KICK_PER_SPEED);
    }
    landing = Math.max(0, landing - seconds);
    const stepped = Math.floor(walker.phase * 2) !== Math.floor(lastPhase * 2);
    if (walker.grounded && stepped && Math.abs(walker.speed) > 0.1) rig.kick(FOOTSTEP_KICK);
    lastFallSpeed = walker.fallSpeed;
    lastPhase = walker.phase;
  };

  return {
    update: (walker, intent, seconds) => {
      zoom = settleNext ? intent.zoom : zoom + (intent.zoom - zoom) * (1 - Math.exp(-ZOOM_RATE * seconds));
      reactToBody(walker, seconds);
      stack.sync('rest', intent.resting && Math.abs(walker.speed) < 0.05);
      stack.sync('flight', airborne > AIRBORNE_SECONDS);
      stack.sync('landing', landing > 0);
      stack.sync('space', zoom > SPACE_ENTER_ZOOM);
      const profile = settleNext ? stack.settle() : stack.update(seconds);
      if (settleNext) rig.snap();
      settleNext = false;
      current = rig.update({ anchor: walker.position, forward: intent.heading, yaw: intent.yaw, pitchOffset: intent.pitch, zoom, profile }, occluder, seconds);
    },
    snap: () => {
      settleNext = true;
    },
    carry: (through) => {
      rig.carry(through);
      current = { ...current, eye: through(current.eye), target: through(current.target) };
    },
    aim: (eye) => {
      current = { ...current, eye };
    },
    pose: () => current,
    states: stack.states,
  };
}
