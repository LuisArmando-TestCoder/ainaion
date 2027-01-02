import { LIMB, sideSign, type BodyPose, type Side } from '../body/anatomy.ts';
import { mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Plough } from '../world/footprint.ts';
import { FOOTPRINT } from '../world/terrain-params.ts';
import type { Ground } from './walker.ts';

export interface FootPlant {
  readonly position: Vec3;
  readonly forward: Vec3;
  readonly side: number;
  readonly press?: number;
}

const HEEL_TO_PRINT_CENTER = 0.45;

export function plantOf(pose: BodyPose, side: Side, ground: Ground): FootPlant {
  const ankle = pose[`ankle${side}`];
  const toe = pose[`toe${side}`];
  const up = normalize(mix(ankle, toe, HEEL_TO_PRINT_CENTER));
  return {
    position: scale(up, ground.under(up).radius),
    forward: normalize(tangentPart(sub(toe, ankle), up)),
    side: sideSign(side),
  };
}

export function pressedBy(point: Vec3, forward: Vec3, press: number, ground: Ground): FootPlant {
  const up = normalize(point);
  return { position: scale(up, ground.under(up).radius), forward: normalize(tangentPart(forward, up)), side: 0, press };
}

export interface FootDrag {
  readonly side: Side | 'thrust';
  readonly position: Vec3;
  readonly lift: number;
  readonly plough?: Plough;
}

export function dragOf(pose: BodyPose, side: Side, ground: Ground): FootDrag {
  const ankle = pose[`ankle${side}`];
  const lift = Math.hypot(...ankle) - ground.under(normalize(ankle)).radius - LIMB.ankleHeight;
  return { side, position: plantOf(pose, side, ground).position, lift };
}

export interface Footprint {
  readonly position: Vec3;
  readonly forward: Vec3;
  readonly side: number;
  readonly strength: number;
}

export interface FootprintField {
  readonly add: (plant: FootPlant, seconds: number) => void;
  readonly at: (seconds: number) => readonly Footprint[];
  readonly count: () => number;
  readonly forgetAfter: (seconds: number) => void;
}

interface Stamp extends FootPlant {
  readonly born: number;
}

export function footprintStrength(age: number): number {
  return Math.exp(-age / FOOTPRINT.fillSeconds);
}

export function createFootprintField(): FootprintField {
  const stamps: Stamp[] = [];
  let added = 0;
  const at = (seconds: number): Footprint[] =>
    stamps.map((stamp) => ({ position: stamp.position, forward: stamp.forward, side: stamp.side, strength: footprintStrength(seconds - stamp.born) * (stamp.press ?? 1) }));
  return {
    add: (plant, seconds) => {
      stamps.push({ ...plant, born: seconds });
      added += 1;
      if (stamps.length > FOOTPRINT.capacity) stamps.shift();
    },
    at,
    count: () => added,
    forgetAfter: (seconds) => {
      while (stamps.length > 0 && stamps.at(-1)!.born > seconds) stamps.pop();
    },
  };
}
