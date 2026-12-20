import { solveTwoBone } from '../body/two-bone.ts';
import { add, cross, distanceBetween, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Species } from './species.ts';
import { onSurface, type Surface } from './surface.ts';

export type LegSide = 1 | -1;

export interface Leg {
  readonly mount: number;
  readonly side: LegSide;
  readonly foot: Vec3;
  readonly gripping: boolean;
  readonly from: Vec3;
  readonly progress: number;
}

export interface LegFrame {
  readonly hip: Vec3;
  readonly up: Vec3;
  readonly right: Vec3;
  readonly forward: Vec3;
}

export interface LegBones {
  readonly hip: Vec3;
  readonly knee: Vec3;
  readonly foot: Vec3;
}

export interface Stride {
  readonly travel: Vec3;
  readonly speed: number;
}

const RELEASE_STRETCH = 0.97;
const KNEE_UPWARD = 0.6;
const LANDING_REACH = 0.92;

export function reachOf(species: Species): number {
  return species.upperLeg + species.lowerLeg;
}

export function spineForward(spine: readonly Vec3[], index: number): Vec3 {
  const ahead = spine[Math.max(0, index - 1)];
  const behind = spine[Math.min(spine.length - 1, index + 1)];
  const up = normalize(spine[index]);
  return normalize(tangentPart(sub(ahead, behind), up));
}

export function legFrame(species: Species, spine: readonly Vec3[], leg: Pick<Leg, 'mount' | 'side'>): LegFrame {
  const mount = species.legs[leg.mount];
  const base = spine[mount.spineIndex];
  const up = normalize(base);
  const forward = spineForward(spine, mount.spineIndex);
  const right = normalize(cross(forward, up));
  return { hip: add(add(base, scale(right, leg.side * species.hipHalfWidth)), scale(forward, mount.ahead)), up, right, forward };
}

export function restFor(species: Species, leg: Pick<Leg, 'side'>, frame: LegFrame, surface: Surface): Vec3 {
  return onSurface(surface, add(frame.hip, scale(frame.right, leg.side * species.footSpread)));
}

export function stepSeconds(species: Species, speed: number): number {
  return Math.min(species.stepSeconds, Math.max(species.quickestStepSeconds, species.stepTrigger / Math.max(Math.abs(speed), 1e-3)));
}

function landingSpot(species: Species, leg: Leg, frame: LegFrame, stride: Stride, surface: Surface): Vec3 {
  const lead = Math.min(species.maxLead, Math.abs(stride.speed) * stepSeconds(species, stride.speed));
  return onSurface(surface, add(restFor(species, leg, frame, surface), scale(normalize(stride.travel), lead)));
}

export function createLeg(species: Species, spine: readonly Vec3[], mount: number, side: LegSide, surface: Surface): Leg {
  const foot = restFor(species, { side }, legFrame(species, spine, { mount, side }), surface);
  return { mount, side, foot, gripping: true, from: foot, progress: 1 };
}

export function overstretched(species: Species, leg: Leg, frame: LegFrame): boolean {
  return distanceBetween(leg.foot, frame.hip) > reachOf(species) * RELEASE_STRETCH;
}

export function wantsStep(species: Species, leg: Leg, frame: LegFrame, surface: Surface): boolean {
  return distanceBetween(leg.foot, restFor(species, leg, frame, surface)) > species.stepTrigger;
}

function withinReach(species: Species, hip: Vec3, point: Vec3, share = 1): Vec3 {
  const offset = sub(point, hip);
  const limit = reachOf(species) * share;
  const span = Math.hypot(...offset);
  return span <= limit ? point : add(hip, scale(offset, limit / span));
}

export function lift(leg: Leg): Leg {
  return { ...leg, gripping: false, from: leg.foot, progress: 0 };
}

export function swing(species: Species, leg: Leg, frame: LegFrame, stride: Stride, seconds: number, surface: Surface): Leg {
  const target = withinReach(species, frame.hip, landingSpot(species, leg, frame, stride, surface), LANDING_REACH);
  const progress = Math.min(1, leg.progress + seconds / stepSeconds(species, stride.speed));
  if (progress >= 1) return { ...leg, foot: target, gripping: true, progress: 1 };
  const arc = scale(frame.up, species.stepLift * Math.sin(Math.PI * progress));
  return { ...leg, foot: withinReach(species, frame.hip, add(mix(leg.from, target, progress), arc)), progress };
}

export function legBones(species: Species, leg: Leg, frame: LegFrame): LegBones {
  const pole = normalize(add(scale(frame.up, KNEE_UPWARD), scale(frame.right, leg.side)));
  const solved = solveTwoBone(frame.hip, leg.foot, species.upperLeg, species.lowerLeg, pole);
  return { hip: frame.hip, knee: solved.middle, foot: solved.end };
}
