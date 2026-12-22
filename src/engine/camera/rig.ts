import { add, cross, mix, normalize, rotateAround, scale, type Vec3 } from '../math/vec3.ts';
import { PITCH_DISTANCE_CURVE, sampleCurve, type CameraProfile } from './profiles.ts';
import { createShake } from './shake.ts';

export interface CameraPose {
  readonly eye: Vec3;
  readonly target: Vec3;
  readonly up: Vec3;
  readonly fieldOfView: number;
}

export type Occluder = (from: Vec3, to: Vec3) => number;

export interface RigInput {
  readonly anchor: Vec3;
  readonly forward: Vec3;
  readonly yaw: number;
  readonly pitchOffset: number;
  readonly zoom: number;
  readonly profile: CameraProfile;
}

export interface CameraRig {
  readonly update: (input: RigInput, occluder: Occluder, seconds: number) => CameraPose;
  readonly kick: (amplitude: number) => void;
  readonly snap: () => void;
  readonly carry: (through: (point: Vec3) => Vec3) => void;
}

export const DISTANCE_UNIT = 7;
const COLLISION_MARGIN = 0.35;
const MIN_DISTANCE = 0.6;
const PULL_IN_RATE = 25;
const RECOVER_RATE = 1.8;
const WHISKER_ANGLE = 0.45;
const WHISKER_WEIGHT = 0.5;
const ORBIT_FREEDOM = 0.2;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}

export function clampPitch(pitch: number, profile: CameraProfile): number {
  return Math.min(profile.pitchMax, Math.max(profile.pitchMin, pitch));
}

export function desiredDistance(zoom: number, pitch: number, profile: CameraProfile): number {
  const groundCurve = sampleCurve(PITCH_DISTANCE_CURVE, pitch);
  return DISTANCE_UNIT * zoom * profile.distance * (groundCurve + (1 - groundCurve) * profile.core);
}

export function createCameraRig(): CameraRig {
  const shake = createShake();
  let focus: Vec3 | undefined;
  let distance: number | undefined;
  let snapNext = true;

  return {
    kick: shake.kick,
    snap: () => {
      snapNext = true;
    },
    carry: (through) => {
      focus = focus && through(focus);
    },
    update: (input, occluder, seconds) => {
      const { profile } = input;
      const up = normalize(input.anchor);
      const right = normalize(cross(input.forward, up));
      const goal = add(add(input.anchor, scale(up, profile.targetHeight)), scale(right, profile.shoulder));
      const follow = snapNext ? 1 : 1 - Math.exp(-profile.focusRate * seconds);
      focus = focus ? mix(focus, goal, follow) : goal;
      const target = mix(focus, [0, 0, 0], profile.core);

      const pitch = clampPitch(profile.pitch + input.pitchOffset, profile);
      const back = scale(rotateAround(input.forward, up, input.yaw), -1);
      const offset = normalize(add(scale(back, Math.cos(pitch)), scale(up, Math.sin(pitch))));
      const wanted = desiredDistance(input.zoom, pitch, profile);

      const direct = wanted * occluder(target, add(target, scale(offset, wanted))) - COLLISION_MARGIN;
      const whiskers = [-WHISKER_ANGLE, WHISKER_ANGLE].map((angle) => {
        const ray = rotateAround(offset, up, angle);
        return wanted * occluder(target, add(target, scale(ray, wanted)));
      });
      const anticipated = wanted + (Math.min(...whiskers) - wanted) * WHISKER_WEIGHT;
      const freedom = smoothstep(0, ORBIT_FREEDOM, profile.core);
      const limit = Math.max(MIN_DISTANCE, direct + (wanted - direct) * freedom);
      const collided = Math.max(MIN_DISTANCE, Math.min(direct, anticipated));
      const allowed = collided + (wanted - collided) * freedom;

      if (distance === undefined || snapNext) distance = allowed;
      else {
        const rate = allowed < distance ? PULL_IN_RATE : RECOVER_RATE;
        distance += (allowed - distance) * (1 - Math.exp(-rate * seconds));
        distance = Math.min(distance, limit);
      }
      snapNext = false;

      const [shakeX, shakeY] = shake.update(seconds);
      const side = normalize(cross(offset, up));
      const eye = add(add(add(target, scale(offset, distance)), scale(side, shakeX)), scale(up, shakeY));
      const spaceUp = normalize(cross(up, normalize(cross(input.forward, up))));
      return { eye, target, up: normalize(mix(up, spaceUp, profile.core)), fieldOfView: profile.fieldOfView };
    },
  };
}
