import { CONTACT_RADIUS, sideSign, SIDES, type BodyPose, type Side } from '../body/anatomy.ts';
import { add, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { FOOTPRINT } from '../world/terrain-params.ts';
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

const TOUCHING = 0.004;
const LIFTED = 0.015;

export function footClearance(pose: BodyPose, side: Side, ground: Ground): number {
  return Math.min(
    ...([`ankle${side}`, `toe${side}`] as const).map((joint) => length(pose[joint]) - ground.under(normalize(pose[joint])).radius - CONTACT_RADIUS[joint]),
  );
}

export interface TouchdownDetector {
  readonly step: (pose: BodyPose) => Side[];
}

export function createTouchdownDetector(pose: BodyPose, ground: Ground): TouchdownDetector {
  const airborne = { L: footClearance(pose, 'L', ground) > LIFTED, R: footClearance(pose, 'R', ground) > LIFTED };
  return {
    step: (next) =>
      SIDES.filter((side) => {
        const clearance = footClearance(next, side, ground);
        const landed = airborne[side] && clearance <= TOUCHING;
        if (clearance > LIFTED) airborne[side] = true;
        if (landed) airborne[side] = false;
        return landed;
      }),
  };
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
      groupBounds(prints.map((print) => print.position)).forEach((bound, group) => target.set(bound, FOOTPRINT.capacity * 8 + group * 4));
      return prints.length;
    },
  };
}

export const FOOTPRINT_FLOATS = FOOTPRINT.capacity * 8 + (FOOTPRINT.capacity / FOOTPRINT.groupSize) * 4;

export function groupBounds(positions: readonly Vec3[]): number[][] {
  const groups = Math.ceil(positions.length / FOOTPRINT.groupSize);
  return Array.from({ length: groups }, (_, group) => {
    const members = positions.slice(group * FOOTPRINT.groupSize, (group + 1) * FOOTPRINT.groupSize);
    const centre = scale(members.reduce((sum, position) => add(sum, position), [0, 0, 0] as Vec3), 1 / members.length);
    return [...centre, Math.max(...members.map((position) => length(sub(position, centre)))) + FOOTPRINT.reach];
  });
}
