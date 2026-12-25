/** @central The geometry of portals, shared by physics, the camera and the renderer: frames, passage between a pair, crossing tests, clip planes, visibility past the horizon and terrain. Where portals stand is decided by garden-portals.ts. PORTAL holds every portal dimension. */
import { add, cross, distanceBetween, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { solidAt, type Planet } from './planet.ts';
import type { Sight } from './voxel-sight.ts';
import type { Solid } from './voxel-volume.ts';

export const PORTAL = {
  width: 2.4,
  height: 3.4,
  rim: 0.18,
  line: 0.022,
  outerLine: 0.012,
  outerLineAt: 0.09,
  sunk: 0.25,
  farthestSeen: 320,
  sightClearance: 0.3,
  screenMargin: 0.02,
  walkerMiddle: 1,
  hidesBeside: 0.6,
  thickness: 0.3,
  doorwayReach: 1.8,
  doorwayMargin: 0.4,
  eyeMargin: 0.4,
  eyeArchRise: 0.5,
  eyeSqueezeMetres: 1,
  eyeReleaseRate: 3,
  eyeSlack: 0.05,
} as const;

export interface PortalSize {
  readonly width: number;
  readonly height: number;
}

export type PortalOutline = 'light' | 'ink';

export interface Portal extends PortalSize {
  readonly origin: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly normal: Vec3;
  readonly openness?: number;
  readonly isPlain?: boolean;
  readonly outline?: PortalOutline;
}

export type Plane = readonly [number, number, number, number];
export type Projected = readonly [x: number, y: number, w: number];

export interface Passage {
  readonly point: (world: Vec3) => Vec3;
  readonly direction: (world: Vec3) => Vec3;
}

export const OPEN_SPACE: Plane = [0, 0, 0, 1];

export function portalOn(ground: Vec3, toward: Vec3, { width, height }: PortalSize = PORTAL): Portal {
  const up = normalize(ground);
  const normal = normalize(tangentPart(sub(toward, ground), up));
  const origin = add(ground, scale(up, height / 2 - PORTAL.sunk));
  return { origin, right: cross(up, normal), up, normal, width, height };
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

export function footOf({ origin, up, height }: Portal): Vec3 {
  return add(origin, scale(up, PORTAL.sunk - height / 2));
}

export function inOpening({ width, height }: PortalSize, local: Vec3): boolean {
  return Math.abs(local[0]) <= width / 2 && Math.abs(local[1]) <= height / 2;
}

export function steppedThrough(portal: Portal, before: Vec3, after: Vec3): boolean {
  const from = inPortal(portal, before);
  const to = inPortal(portal, after);
  if (from[2] <= 0 || to[2] > 0) return false;
  const share = from[2] / (from[2] - to[2]);
  return inOpening(portal, [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, 0]);
}

export function standsBetween(portal: Portal, eye: Vec3, feet: Vec3): boolean {
  const from = inPortal(portal, eye);
  const to = inPortal(portal, add(feet, scale(normalize(feet), PORTAL.walkerMiddle)));
  if (from[2] * to[2] > 0) return false;
  const share = from[2] / (from[2] - to[2] || 1);
  const wide = { width: portal.width + 2 * PORTAL.hidesBeside, height: portal.height + 2 * PORTAL.hidesBeside };
  return inOpening(wide, [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, 0]);
}

export function flipped(plane: Plane): Plane {
  return [-plane[0], -plane[1], -plane[2], -plane[3]];
}

export function inDoorway(portal: Portal, point: Vec3): boolean {
  const [across, above, ahead] = inPortal(portal, point);
  return Math.abs(ahead) < PORTAL.doorwayReach && Math.abs(across) < portal.width / 2 + PORTAL.doorwayMargin && Math.abs(above) < portal.height / 2 + PORTAL.doorwayMargin;
}

export function eyeHasPassed(portal: Portal, eye: Vec3): boolean {
  return inPortal(portal, eye)[2] <= PORTAL.thickness;
}

const clamped = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

export function eyeThroughOpening(portal: Portal, target: Vec3, eye: Vec3): Vec3 {
  const near = inPortal(portal, target);
  const far = inPortal(portal, eye);
  if (near[2] >= 0) return eye;
  const share = Math.min(1, near[2] / (near[2] - Math.max(0, far[2])));
  const across = near[0] + (far[0] - near[0]) * share;
  const above = near[1] + (far[1] - near[1]) * share;
  const squeeze = clamped(-near[2] / PORTAL.eyeSqueezeMetres, 0, 1);
  const widest = portal.width / 2 - PORTAL.eyeMargin;
  const lowest = -portal.height / 2 + PORTAL.sunk + PORTAL.eyeMargin;
  const highest = portal.height / 2 - portal.width / 2 + PORTAL.eyeArchRise;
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
  return reach.flatMap((y) => reach.map((x) => add(portal.origin, fromPortal(portal, [(x * portal.width) / 2, (y * portal.height) / 2, 0]))));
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
  const halfWidth = portal.width / 2 + PORTAL.rim;
  const halfHeight = portal.height / 2 + PORTAL.rim;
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

export function portalSeen(portal: Portal, eye: Vec3, viewProjection: ArrayLike<number>, sight: Sight): boolean {
  if (!facesViewer(portal, eye) || distanceBetween(portal.origin, eye) > PORTAL.farthestSeen) return false;
  const probes = portalProbes(portal);
  if (!inFrustum(viewProjection, probes)) return false;
  return probes.some((probe) => projected(viewProjection, probe)[2] > 0 && sight.clear(eye, add(probe, scale(portal.normal, PORTAL.sightClearance))));
}

export function eyeHasLeft(exit: Portal, eye: Vec3): boolean {
  return inPortal(exit, eye)[2] > PORTAL.thickness;
}

export function eyeHasReturned(exit: Portal, eye: Vec3): boolean {
  return inPortal(exit, eye)[2] < -(PORTAL.thickness + PORTAL.eyeSlack);
}

export function isInOpening(portal: Portal, point: Vec3): boolean {
  return inOpening(portal, inPortal(portal, point));
}

export function solidGround(planet: Planet): Solid {
  return (point) => solidAt(planet, point);
}

export interface PortalPair {
  readonly near: Portal;
  readonly far: Portal;
}

export function isOpen({ near }: PortalPair): boolean {
  return (near.openness ?? 1) >= 1;
}

export interface Crossing {
  readonly entry: Portal;
  readonly exit: Portal;
}

export function backOf(portal: Portal): Portal {
  return { ...portal, right: scale(portal.right, -1), normal: scale(portal.normal, -1) };
}

export function doorwaysOf(pair: PortalPair): readonly Crossing[] {
  const [nearBack, farBack] = [backOf(pair.near), backOf(pair.far)];
  return [
    { entry: pair.near, exit: pair.far },
    { entry: pair.far, exit: pair.near },
    { entry: nearBack, exit: farBack },
    { entry: farBack, exit: nearBack },
  ];
}

export function reversed({ entry, exit }: Crossing): Crossing {
  return { entry: exit, exit: entry };
}

export function comingOut(side: 'front' | 'back', { near, far }: PortalPair, feet: Vec3): PortalPair {
  const isBefore = inPortal(near, feet)[2] > 0;
  return isBefore === (side === 'front') ? { near, far } : { near: backOf(near), far };
}

const waistOf = (feet: Vec3): Vec3 => add(feet, scale(normalize(feet), PORTAL.walkerMiddle));

export function eyeLeading(pair: PortalPair, eye: Vec3, feet: Vec3): Crossing | null {
  if (!isOpen(pair)) return null;
  const waist = waistOf(feet);
  return doorwaysOf(pair).find(({ entry }) => {
    const [across, above, ahead] = inPortal(entry, eye);
    const beingAhead = inPortal(entry, waist)[2];
    return inDoorway(entry, waist) && inOpening(entry, [across, above, 0]) && beingAhead > ahead && ahead > 0 && ahead <= PORTAL.thickness;
  }) ?? null;
}

export function crossingOf(pair: PortalPair, before: Vec3, after: Vec3): Crossing | null {
  if (!isOpen(pair)) return null;
  return doorwaysOf(pair).find((doorway) => steppedThrough(doorway.entry, waistOf(before), waistOf(after))) ?? null;
}
