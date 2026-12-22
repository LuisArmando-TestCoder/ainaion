/** @central The geometry of portals, shared by physics, the camera and the renderer: frames, passage between a pair, crossing tests, clip planes, visibility past the horizon and terrain, and where a pair is placed. PORTAL holds every portal dimension. */
import { add, cross, distanceBetween, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { biomeOnGround } from './ground-kind.ts';
import { nearestWhere, ringAround } from './places.ts';
import { solidAt, surfaceRadius, type Planet } from './planet.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const PORTAL = {
  width: 2.4,
  height: 3.4,
  rim: 0.18,
  sunk: 0.25,
  farthestSeen: 320,
  sightStep: 1,
  sightClearance: 0.3,
  screenMargin: 0.02,
  flatWithin: 0.45,
  flatSpan: 1.8,
  fromHome: 24,
  fromLandmark: 85,
  walkerMiddle: 1,
  thickness: 0.3,
  doorwayReach: 1.8,
  doorwayMargin: 0.4,
  eyeMargin: 0.4,
  eyeArchRise: 0.5,
  eyeSqueezeMetres: 1,
  searchRings: 60,
  searchRingMetres: 6,
} as const;

export interface Portal {
  readonly origin: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly normal: Vec3;
}

export type Plane = readonly [number, number, number, number];
export type Projected = readonly [x: number, y: number, w: number];

export interface Passage {
  readonly point: (world: Vec3) => Vec3;
  readonly direction: (world: Vec3) => Vec3;
}

export const OPEN_SPACE: Plane = [0, 0, 0, 1];

export function portalOn(ground: Vec3, toward: Vec3): Portal {
  const up = normalize(ground);
  const normal = normalize(tangentPart(sub(toward, ground), up));
  const origin = add(ground, scale(up, PORTAL.height / 2 - PORTAL.sunk));
  return { origin, right: cross(up, normal), up, normal };
}

export function inPortal(portal: Portal, world: Vec3): Vec3 {
  const offset = sub(world, portal.origin);
  return [dot(offset, portal.right), dot(offset, portal.up), dot(offset, portal.normal)];
}

function fromPortal(portal: Portal, local: Vec3): Vec3 {
  return add(scale(portal.right, local[0]), add(scale(portal.up, local[1]), scale(portal.normal, local[2])));
}

export function passageThrough(entry: Portal, exit: Portal): Passage {
  const turned = (local: Vec3): Vec3 => [-local[0], local[1], -local[2]];
  const direction = (world: Vec3): Vec3 => fromPortal(exit, turned([dot(world, entry.right), dot(world, entry.up), dot(world, entry.normal)]));
  return { point: (world) => add(exit.origin, fromPortal(exit, turned(inPortal(entry, world)))), direction };
}

export function inOpening(local: Vec3): boolean {
  return Math.abs(local[0]) <= PORTAL.width / 2 && Math.abs(local[1]) <= PORTAL.height / 2;
}

export function steppedThrough(portal: Portal, before: Vec3, after: Vec3): boolean {
  const from = inPortal(portal, before);
  const to = inPortal(portal, after);
  if (from[2] <= 0 || to[2] > 0) return false;
  const share = from[2] / (from[2] - to[2]);
  return inOpening([from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, 0]);
}

export function flipped(plane: Plane): Plane {
  return [-plane[0], -plane[1], -plane[2], -plane[3]];
}

export function inDoorway(portal: Portal, point: Vec3): boolean {
  const [across, above, ahead] = inPortal(portal, point);
  return Math.abs(ahead) < PORTAL.doorwayReach && Math.abs(across) < PORTAL.width / 2 + PORTAL.doorwayMargin && Math.abs(above) < PORTAL.height / 2 + PORTAL.doorwayMargin;
}

export function eyeHasPassed(portal: Portal, eye: Vec3): boolean {
  return inPortal(portal, eye)[2] <= PORTAL.thickness;
}

const clamped = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

export function eyeThroughOpening(portal: Portal, target: Vec3, eye: Vec3): Vec3 {
  const near = inPortal(portal, target);
  const far = inPortal(portal, eye);
  if (near[2] >= 0 || far[2] <= 0) return eye;
  const share = near[2] / (near[2] - far[2]);
  const across = near[0] + (far[0] - near[0]) * share;
  const above = near[1] + (far[1] - near[1]) * share;
  const squeeze = clamped(-near[2] / PORTAL.eyeSqueezeMetres, 0, 1);
  const widest = PORTAL.width / 2 - PORTAL.eyeMargin;
  const lowest = -PORTAL.height / 2 + PORTAL.sunk + PORTAL.eyeMargin;
  const highest = PORTAL.height / 2 - PORTAL.width / 2 + PORTAL.eyeArchRise;
  const through: Vec3 = [clamped(across, -widest, widest), clamped(above, lowest, highest), 0];
  const span = distanceBetween(target, eye);
  const lined = add(target, scale(normalize(sub(add(portal.origin, fromPortal(portal, through)), target)), span));
  const eased: Vec3 = [eye[0] + (lined[0] - eye[0]) * squeeze, eye[1] + (lined[1] - eye[1]) * squeeze, eye[2] + (lined[2] - eye[2]) * squeeze];
  return add(target, scale(normalize(sub(eased, target)), span));
}

export function facesViewer(portal: Portal, eye: Vec3): boolean {
  return inPortal(portal, eye)[2] > 0;
}

export function clipPlaneOf(portal: Portal): Plane {
  return [portal.normal[0], portal.normal[1], portal.normal[2], -dot(portal.normal, portal.origin)];
}

export function portalProbes(portal: Portal): Vec3[] {
  const reach = [-0.9, 0, 0.9];
  return reach.flatMap((y) => reach.map((x) => add(portal.origin, fromPortal(portal, [(x * PORTAL.width) / 2, (y * PORTAL.height) / 2, 0]))));
}

export function projected(viewProjection: ArrayLike<number>, point: Vec3): Projected {
  const along = (row: number): number => viewProjection[row]! * point[0] + viewProjection[4 + row]! * point[1] + viewProjection[8 + row]! * point[2] + viewProjection[12 + row]!;
  return [along(0), along(1), along(3)];
}

export function inFrustum(viewProjection: ArrayLike<number>, points: readonly Vec3[]): boolean {
  const clip = points.map((point) => projected(viewProjection, point));
  const outside = (test: (point: Projected) => boolean): boolean => clip.every(test);
  return !(outside(([, , w]) => w <= 0) || outside(([x, , w]) => x < -w) || outside(([x, , w]) => x > w) || outside(([, y, w]) => y < -w) || outside(([, y, w]) => y > w));
}

export interface ScreenRegion {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export const WHOLE_SCREEN: ScreenRegion = { left: 0, top: 0, right: 1, bottom: 1 };

function portalCorners(portal: Portal): Vec3[] {
  const halfWidth = PORTAL.width / 2 + PORTAL.rim;
  const halfHeight = PORTAL.height / 2 + PORTAL.rim;
  return [-1, 1].flatMap((y) => [-1, 1].map((x) => add(portal.origin, fromPortal(portal, [x * halfWidth, y * halfHeight, 0]))));
}

export function screenRegionOf(portal: Portal, viewProjection: ArrayLike<number>): ScreenRegion {
  const clip = portalCorners(portal).map((corner) => projected(viewProjection, corner));
  if (clip.some(([, , w]) => w <= 0)) return WHOLE_SCREEN;
  const across = clip.map(([x, , w]) => x / w / 2 + 0.5);
  const down = clip.map(([, y, w]) => 0.5 - y / w / 2);
  const within = (share: number): number => Math.max(0, Math.min(1, share));
  return {
    left: within(Math.min(...across) - PORTAL.screenMargin),
    top: within(Math.min(...down) - PORTAL.screenMargin),
    right: within(Math.max(...across) + PORTAL.screenMargin),
    bottom: within(Math.max(...down) + PORTAL.screenMargin),
  };
}

export type Solid = (point: Vec3) => boolean;

export function sightClear(solid: Solid, from: Vec3, to: Vec3): boolean {
  const span = distanceBetween(from, to);
  const steps = Math.max(1, Math.ceil(span / PORTAL.sightStep));
  for (let step = 1; step < steps; step++) {
    const share = step / steps;
    if (solid([from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, from[2] + (to[2] - from[2]) * share])) return false;
  }
  return true;
}

export function portalSeen(portal: Portal, eye: Vec3, viewProjection: ArrayLike<number>, solid: Solid): boolean {
  if (!facesViewer(portal, eye) || distanceBetween(portal.origin, eye) > PORTAL.farthestSeen) return false;
  const probes = portalProbes(portal);
  if (!inFrustum(viewProjection, probes)) return false;
  return probes.some((probe) => projected(viewProjection, probe)[2] > 0 && sightClear(solid, eye, add(probe, scale(portal.normal, PORTAL.sightClearance))));
}

export function solidGround(planet: Planet): Solid {
  return (point) => solidAt(planet, point);
}

export interface PortalPair {
  readonly near: Portal;
  readonly far: Portal;
}

function levelGround(planet: Planet, fits: (direction: Vec3) => boolean): (direction: Vec3) => boolean {
  const dry = (direction: Vec3): boolean => surfaceRadius(planet, direction) > PLANET.radius + TERRAIN.seaLevel + 1;
  return (direction) => {
    if (!dry(direction) || !fits(direction)) return false;
    const here = surfaceRadius(planet, direction);
    return ringAround(direction, PORTAL.flatSpan, 8).every((around) => Math.abs(surfaceRadius(planet, around) - here) < PORTAL.flatWithin);
  };
}

function groundPoint(planet: Planet, direction: Vec3): Vec3 {
  return scale(direction, surfaceRadius(planet, direction));
}

export function portalPair(planet: Planet, home: Vec3, landmark: Vec3): PortalPair | null {
  const meadow = levelGround(planet, (direction) => biomeOnGround(planet, direction).meadow > 0.8);
  const snow = levelGround(planet, (direction) => biomeOnGround(planet, direction).snow > 0.8);
  const start = normalize(home);
  const beside = ringAround(start, PORTAL.fromHome).find(meadow) ?? nearestWhere(start, (direction) => direction !== start && meadow(direction), PORTAL.searchRings, PORTAL.searchRingMetres);
  const away = nearestWhere(ringAround(normalize(landmark), PORTAL.fromLandmark)[0]!, snow, PORTAL.searchRings, PORTAL.searchRingMetres) ?? nearestWhere(start, snow, PORTAL.searchRings * 4, PORTAL.searchRingMetres);
  if (!beside || !away) return null;
  return { near: portalOn(groundPoint(planet, beside), groundPoint(planet, start)), far: portalOn(groundPoint(planet, away), scale(normalize(landmark), PLANET.radius)) };
}

export interface Crossing {
  readonly entry: Portal;
  readonly exit: Portal;
}

export function crossingOf(pair: PortalPair, before: Vec3, after: Vec3): Crossing | null {
  const middle = (feet: Vec3): Vec3 => add(feet, scale(normalize(feet), PORTAL.walkerMiddle));
  if (steppedThrough(pair.near, middle(before), middle(after))) return { entry: pair.near, exit: pair.far };
  if (steppedThrough(pair.far, middle(before), middle(after))) return { entry: pair.far, exit: pair.near };
  return null;
}
