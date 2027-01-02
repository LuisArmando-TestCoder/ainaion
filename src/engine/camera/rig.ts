/** @central The camera on its boom. The boom starts at the being, never in a wall: the point it looks at is pulled in beside the being where stone is near and comes back only slowly, so a rough wall that he walks along does not shake it, the boom is as thick as the lens so it never grazes a corner, and where there is no room behind the being it rises over the shoulder. The eye therefore always stands in open air. From space nothing can stand in the way, so there the boom feels for no walls: rays that long would cost more than the whole rest of a step. The feelers that foresee walls beside the boom take turns, a third of them in each step, and the others tell what they felt last; the boom itself is felt along in every step. It gathers speed when it is pulled in, so a wall that is felt late never makes it leap, and only the room right behind the lens may hurry it. */
import { add, cross, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { elevationOf, levelOf, topOver } from './pitch.ts';
import { PITCH_DISTANCE_CURVE, sampleCurve, STEEP_PITCH, type CameraProfile } from './profiles.ts';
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
const MIN_DISTANCE = 0.05;
const LENS_ROOM = 0.2;
const LIFT = { none: 2.2, full: 0.7, radians: 0.85, rate: 5, leastPitch: 0.14, worthwhile: 0.5 } as const;
const PULL_IN_RATE = 25;
const PULL_IN_FASTEST = 15;
const PULL_IN_GATHERS = 54;
const RECOVER_RATE = 1.8;
const FEELERS = { apart: 0.1, each: 6, metresPerRadian: 6, turns: 3 } as const;
const FEELER_ANGLES = Array.from({ length: FEELERS.each }, (_, index) => (index + 1) * FEELERS.apart);
const ORBIT_FREEDOM = 0.2;
const CLEAR_OF_THE_HORIZON = 0.2;
const FREE = 1;

interface BoomRoom {
  readonly limit: number;
  readonly allowed: number;
}

export function desiredDistance(zoom: number, pitch: number, profile: CameraProfile): number {
  const groundCurve = sampleCurve(PITCH_DISTANCE_CURVE, elevationOf(pitch));
  return DISTANCE_UNIT * zoom * profile.distance * (groundCurve + (1 - groundCurve) * profile.overview);
}

const FARTHEST_LAG = 6;

const atMost = (apart: Vec3, metres: number): Vec3 => scale(apart, Math.min(1, metres / Math.max(Math.hypot(...apart), 1e-9)));

export function createCameraRig(): CameraRig {
  const shake = createShake();
  let focus: Vec3 | undefined;
  let distance: number | undefined;
  let pullsIn = 0;
  let lift = 0;
  let beside = 1;
  let snapNext = true;
  let steps = 0;
  let felt: readonly number[] = [];

  return {
    kick: shake.kick,
    snap: () => {
      snapNext = true;
    },
    carry: (through) => {
      felt = [];
      focus = focus && through(focus);
    },
    update: (input, occluder, seconds) => {
      const { profile } = input;
      const up = normalize(input.anchor);
      const right = normalize(cross(input.forward, up));
      const goal = add(add(input.anchor, scale(up, profile.targetHeight)), scale(right, profile.shoulder));
      const follow = snapNext ? 1 : 1 - Math.exp(-profile.focusRate * seconds);
      focus = focus ? add(goal, atMost(scale(sub(focus, goal), 1 - follow), FARTHEST_LAG)) : goal;
      const chest = add(input.anchor, scale(up, profile.targetHeight));
      const room = occluder(chest, focus);
      beside = snapNext ? room : Math.min(room, beside + (room - beside) * (1 - Math.exp(-RECOVER_RATE * seconds)));
      const target = mix(chest, focus, beside);

      const level = levelOf(input.pitchOffset, profile);
      const steepest = Math.max(level, STEEP_PITCH);
      const back = scale(rotateAround(input.forward, up, input.yaw), -1);
      const across = normalize(cross(back, up));
      const boomAt = (angle: number): Vec3 => normalize(add(scale(back, Math.cos(angle)), scale(up, Math.sin(angle))));
      const wanted = desiredDistance(input.zoom, level, profile);
      const reachAlong = (ray: Vec3): number => wanted * occluder(target, add(target, scale(ray, wanted)));
      const roomAlong = (ray: Vec3): number => {
        const above = cross(across, ray);
        const reach = reachAlong(ray);
        const end = add(target, scale(ray, reach));
        const corners = [-LENS_ROOM, LENS_ROOM].flatMap((aside) => [add(end, scale(across, aside)), add(end, scale(above, aside))]);
        return reach * Math.min(...corners.map((corner) => occluder(target, corner))) - COLLISION_MARGIN;
      };
      const roomAt = (angle: number): number => reachAlong(boomAt(Math.min(steepest, angle))) - COLLISION_MARGIN;
      const liftOverTheShoulder = (): number => {
        const behind = roomAt(Math.max(level, LIFT.leastPitch));
        const over = level + LIFT.radians;
        const roomier = roomAt(over) > roomAt(LIFT.leastPitch) ? over : LIFT.leastPitch;
        const cramped = smoothstep(0, Math.cos(STEEP_PITCH), Math.cos(level)) * (1 - smoothstep(LIFT.full, Math.min(LIFT.none, wanted), behind)) * smoothstep(0, LIFT.worthwhile, roomAt(roomier) - behind);
        return cramped * (roomier - level);
      };
      const soaring = smoothstep(0, ORBIT_FREEDOM, profile.overview);
      lift += ((soaring === FREE ? 0 : liftOverTheShoulder()) - lift) * (snapNext ? 1 : 1 - Math.exp(-LIFT.rate * seconds));
      const pitch = Math.min(steepest, level + lift);
      const offset = boomAt(pitch);

      const roomToward = ({ angle, ray }: { readonly angle: number; readonly ray: Vec3 }): number => {
        const reach = reachAlong(ray);
        const apart = Math.max(0, angle - LENS_ROOM / Math.max(LENS_ROOM, reach));
        return reach - COLLISION_MARGIN + apart * FEELERS.metresPerRadian;
      };
      const roomBetweenWalls = (freedom: number): BoomRoom => {
        const direct = roomAlong(offset);
        const beside = FEELER_ANGLES.flatMap((angle) => [-angle, angle].map((aside) => ({ angle, ray: rotateAround(offset, up, aside) })));
        const above = FEELER_ANGLES.map((angle) => ({ angle, ray: boomAt(pitch + angle) }));
        steps += 1;
        felt = [...beside, ...above].map((feeler, index) => (snapNext || felt[index] === undefined || (index + steps) % FEELERS.turns === 0 ? roomToward(feeler) : felt[index]));
        const anticipated = Math.min(...felt);
        const collided = Math.max(MIN_DISTANCE, Math.min(direct, anticipated));
        return { limit: Math.max(MIN_DISTANCE, direct + (wanted - direct) * freedom), allowed: collided + (wanted - collided) * freedom };
      };
      const freedom = soaring * smoothstep(0, CLEAR_OF_THE_HORIZON, elevationOf(pitch));
      const { limit, allowed } = freedom === FREE ? { limit: wanted, allowed: wanted } : roomBetweenWalls(freedom);

      if (distance === undefined || snapNext) [distance, pullsIn] = [allowed, 0];
      else {
        const before = distance;
        const rate = allowed < distance ? PULL_IN_RATE : RECOVER_RATE;
        const fastest = Math.min(PULL_IN_FASTEST, pullsIn + PULL_IN_GATHERS * seconds);
        distance = Math.min(limit, distance + Math.max(-fastest * seconds, (allowed - distance) * (1 - Math.exp(-rate * seconds))));
        pullsIn = seconds > 0 ? Math.max(0, before - distance) / seconds : pullsIn;
      }
      snapNext = false;

      const [shakeX, shakeY] = shake.update(seconds);
      const still = add(target, scale(offset, distance));
      const shaken = add(add(still, scale(across, shakeX)), scale(up, shakeY));
      const eye = mix(still, shaken, occluder(still, shaken));
      return { eye, target, up: Math.abs(pitch) <= STEEP_PITCH ? up : topOver(pitch, back, up), fieldOfView: profile.fieldOfView };
    },
  };
}
