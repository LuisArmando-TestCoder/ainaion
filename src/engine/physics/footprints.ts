import { sideSign, SIDES, type BodyPose, type Side } from '../body/anatomy.ts';
import { mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { FOOTPRINT } from '../world/terrain-params.ts';
import type { Impact } from './ragdoll.ts';
import type { Ground } from './walker.ts';

export interface FootPlant {
  readonly position: Vec3;
  readonly forward: Vec3;
  readonly side: number;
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

export function heelStrikes(impacts: readonly Impact[]): Side[] {
  return SIDES.filter((side) => impacts.some((impact) => impact.joint === `ankle${side}`));
}

export interface Footprint {
  readonly position: Vec3;
  readonly forward: Vec3;
  readonly strength: number;
}

export interface FootprintField {
  readonly add: (plant: FootPlant, seconds: number) => void;
  readonly at: (seconds: number) => readonly Footprint[];
  readonly pack: (seconds: number, target: Float32Array) => number;
}

interface Stamp extends FootPlant {
  readonly born: number;
}

export function footprintStrength(age: number): number {
  return Math.exp(-age / FOOTPRINT.fillSeconds);
}

export function createFootprintField(): FootprintField {
  const stamps: Stamp[] = [];
  const at = (seconds: number): Footprint[] =>
    stamps.map((stamp) => ({ position: stamp.position, forward: stamp.forward, strength: footprintStrength(seconds - stamp.born) }));
  return {
    add: (plant, seconds) => {
      stamps.push({ ...plant, born: seconds });
      if (stamps.length > FOOTPRINT.capacity) stamps.shift();
    },
    at,
    pack: (seconds, target) => {
      const prints = at(seconds);
      prints.forEach((print, index) => target.set([...print.position, print.strength, ...print.forward, 0], index * 8));
      return prints.length;
    },
  };
}
