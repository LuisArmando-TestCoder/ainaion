import { add, cross, distanceBetween, dot, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { createLeg, legFrame, lift, overstretched, swing, wantsStep, type Leg, type LegSide } from './limb-motor.ts';
import type { BodyPlan } from './species.ts';
import { onSurface, straddling, type Surface } from './surface.ts';

export interface CreatureBody {
  readonly spine: readonly Vec3[];
  readonly heading: Vec3;
  readonly speed: number;
  readonly sway: number;
  readonly legs: readonly Leg[];
}

export interface Drive {
  readonly toward: Vec3;
  readonly speed: number;
}

const SIDES: readonly LegSide[] = [-1, 1];
const LEAST_TRACTION = 0.35;
const FULL_SWAY_SPEED = 0.6;

export function createBody(species: BodyPlan, at: Vec3, heading: Vec3, surface: Surface): CreatureBody {
  const base = onSurface(surface, at);
  const up = normalize(base);
  const back = scale(normalize(tangentPart(heading, up)), -species.segment);
  const spine = species.spineHeights.map((height, index) => onSurface(surface, add(base, scale(back, index)), height));
  const legs = species.legs.flatMap((_, mount) => SIDES.map((side) => createLeg(species, spine, mount, side, surface)));
  return { spine, heading: normalize(tangentPart(heading, up)), speed: 0, sway: 0, legs };
}

export function traction(body: CreatureBody): number {
  return body.legs.filter((leg) => leg.gripping).length / body.legs.length;
}

function approach(current: number, target: number, maxDelta: number): number {
  return current + Math.max(-maxDelta, Math.min(maxDelta, target - current));
}

function turned(heading: Vec3, toward: Vec3, up: Vec3, maxAngle: number): Vec3 {
  const want = tangentPart(toward, up);
  if (Math.hypot(...want) < 1e-9) return heading;
  const target = normalize(want);
  const angle = Math.atan2(dot(up, cross(heading, target)), dot(heading, target));
  return normalize(tangentPart(rotateAround(heading, up, Math.max(-maxAngle, Math.min(maxAngle, angle))), up));
}

function lastHip(species: BodyPlan): number {
  return Math.max(...species.legs.map((mount) => mount.spineIndex)) + 1;
}

function followLeader(species: BodyPlan, head: Vec3, spine: readonly Vec3[], surface: Surface): Vec3[] {
  return spine.reduce<Vec3[]>((chain, point, index) => {
    if (index === 0) return [head];
    const leader = chain[index - 1];
    const pulled = add(leader, scale(normalize(sub(point, leader)), species.segment));
    if (index > lastHip(species)) return [...chain, onSurface(surface, pulled, species.spineHeights[index])];
    const across = scale(normalize(cross(sub(pulled, leader), pulled)), species.footSpread + species.hipHalfWidth);
    return [...chain, straddling(surface, pulled, across, species.spineHeights[index])];
  }, []);
}

function moveLegs(species: BodyPlan, legs: readonly Leg[], spine: readonly Vec3[], travel: Vec3, speed: number, seconds: number, surface: Surface): Leg[] {
  const moved = [...legs];
  const neighboursGrip = (index: number): boolean =>
    moved.every((other, j) => j === index || other.gripping || (other.mount !== moved[index].mount && other.side !== moved[index].side));
  const frames = legs.map((leg) => legFrame(species, spine, leg));
  const stretch = legs.map((leg, index) => distanceBetween(leg.foot, frames[index].hip));
  const order = legs.map((_, index) => index).sort((a, b) => stretch[b] - stretch[a]);
  order.forEach((index) => {
    const leg = moved[index];
    const frame = frames[index];
    if (!leg.gripping) moved[index] = swing(species, leg, frame, { travel, speed }, seconds, surface);
    else if (overstretched(species, leg, frame)) moved[index] = swing(species, lift(leg), frame, { travel, speed }, seconds, surface);
    else if (wantsStep(species, leg, frame, surface) && neighboursGrip(index)) moved[index] = swing(species, lift(leg), frame, { travel, speed }, seconds, surface);
  });
  return moved;
}

export function stepBody(species: BodyPlan, body: CreatureBody, drive: Drive, seconds: number, surface: Surface): CreatureBody {
  const head = body.spine[0];
  const up = normalize(head);
  const heading = turned(body.heading, drive.toward, up, species.turnRate * seconds);
  const speed = approach(body.speed, drive.speed, species.acceleration * seconds);
  const pulled = speed * (LEAST_TRACTION + (1 - LEAST_TRACTION) * traction(body));
  const sway = body.sway + pulled * seconds * species.undulationRate;
  const swayAngle = species.undulation * Math.sin(2 * Math.PI * sway) * Math.min(1, Math.abs(pulled) / FULL_SWAY_SPEED);
  const travel = rotateAround(heading, up, swayAngle);
  const spine = followLeader(species, onSurface(surface, add(head, scale(travel, pulled * seconds)), species.spineHeights[0]), body.spine, surface);
  const legs = moveLegs(species, body.legs, spine, heading, pulled, seconds, surface);
  return { spine, heading, speed, sway, legs };
}
