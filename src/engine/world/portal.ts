/** @central The geometry of portals, shared by physics, the camera and the renderer: frames, passage between a pair, crossing tests, clip planes, visibility past the horizon and terrain. A portal is a flat door, or the round mouth of a wormhole (`mouth`, its radius): then its plane stands that far in front of its middle, and the pair is turned so that it always faces whoever asks, because a ball can be entered from every side. How light bends around a mouth is in wormhole.ts. Where portals stand is decided by garden-portals.ts. PORTAL holds every portal dimension. What lets a body through is decided by portal-crossing.ts. */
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
  walkerWide: 1.2,
  walkerSteps: 0.2,
  thickness: 0.3,
  doorwayReach: 1.8,
  doorwayMargin: 0.4,
  eyeMargin: 0.4,
  eyeArchRise: 0.5,
  eyeSqueezeMetres: 1,
  eyeReleaseRate: 3,
  eyeSlack: 0.05,
  eyeMouthRoom: 0.4,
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
  readonly isClosing?: boolean;
  readonly isPlain?: boolean;
  readonly outline?: PortalOutline;
  readonly mouth?: number;
  readonly isBacked?: boolean;
}

export type Plane = readonly [number, number, number, number];
export type Projected = readonly [x: number, y: number, w: number];

const clamped = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

export interface Passage {
  readonly point: (world: Vec3) => Vec3;
  readonly direction: (world: Vec3) => Vec3;
}

const NEARLY_ABOVE = 1e-3;

export const OPEN_SPACE: Plane = [0, 0, 0, 1];

export function portalOn(ground: Vec3, toward: Vec3, { width, height }: PortalSize = PORTAL): Portal {
  const up = normalize(ground);
  const normal = normalize(tangentPart(sub(toward, ground), up));
  const origin = add(ground, scale(up, height / 2 - PORTAL.sunk));
  return { origin, right: cross(up, normal), up, normal, width, height };
}

const aheadOf = ({ mouth = 0 }: Pick<Portal, 'mouth'>): number => mouth;

export const reachesOut = ({ mouth }: Pick<Portal, 'mouth'>): number => (mouth === undefined ? PORTAL.thickness : 0);

export function inPortal(portal: Portal, world: Vec3): Vec3 {
  const offset = sub(world, portal.origin);
  return [dot(offset, portal.right), dot(offset, portal.up), dot(offset, portal.normal) - aheadOf(portal)];
}

function fromPortal(portal: Portal, local: Vec3): Vec3 {
  return add(scale(portal.right, local[0]), add(scale(portal.up, local[1]), scale(portal.normal, local[2])));
}

export function placeIn(portal: Portal, [across, above, ahead]: Vec3): Vec3 {
  return add(portal.origin, fromPortal(portal, [across, above, ahead + aheadOf(portal)]));
}

export function turnedToward(portal: Portal, at: Vec3): Portal {
  if (portal.mouth === undefined) return portal;
  const aside = tangentPart(sub(at, portal.origin), portal.up);
  if (dot(aside, aside) < NEARLY_ABOVE * NEARLY_ABOVE) return portal;
  const normal = normalize(aside);
  return { ...portal, normal, right: cross(portal.up, normal) };
}

function turnedAlike(entry: Portal, facing: Portal, exit: Portal): Portal {
  const normal = normalize(add(scale(exit.normal, dot(facing.normal, entry.normal)), scale(exit.right, -dot(facing.normal, entry.right))));
  return { ...exit, normal, right: cross(exit.up, normal) };
}

function mouthsFacing(entry: Portal, exit: Portal, at: Vec3): Crossing {
  const facing = turnedToward(entry, at);
  return { entry: facing, exit: turnedAlike(entry, facing, exit) };
}

export function passageThrough(entry: Portal, exit: Portal): Passage {
  const turned = (local: Vec3): Vec3 => [-local[0], local[1], -local[2]];
  const direction = (world: Vec3): Vec3 => fromPortal(exit, turned([dot(world, entry.right), dot(world, entry.up), dot(world, entry.normal)]));
  return { point: (world) => placeIn(exit, turned(inPortal(entry, world))), direction };
}

export function footOf({ origin, up, height }: Portal): Vec3 {
  return add(origin, scale(up, PORTAL.sunk - height / 2));
}

function metresFromLine(point: Vec3, from: Vec3, to: Vec3): number {
  const along = sub(to, from);
  const share = clamped(dot(sub(point, from), along) / Math.max(dot(along, along), 1e-9), 0, 1);
  return distanceBetween(point, add(from, scale(along, share)));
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
  if (portal.mouth !== undefined) return metresFromLine(portal.origin, eye, add(feet, scale(normalize(feet), PORTAL.walkerMiddle))) < portal.mouth + PORTAL.hidesBeside;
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
  return inPortal(portal, eye)[2] <= reachesOut(portal);
}

interface EyeRoom {
  readonly widest: number;
  readonly lowest: number;
  readonly highest: number;
}

function roomForEye({ width, height, mouth }: Portal, before: number): EyeRoom {
  const round = PORTAL.eyeMouthRoom + before;
  if (mouth !== undefined) return { widest: round, lowest: -round, highest: round };
  return { widest: width / 2 - PORTAL.eyeMargin, lowest: -height / 2 + PORTAL.sunk + PORTAL.eyeMargin, highest: height / 2 - width / 2 + PORTAL.eyeArchRise };
}

export function metresAwayFrom(portal: Portal, eye: Vec3): number {
  return distanceBetween(portal.origin, eye) - aheadOf(portal);
}

export function eyeKeptOutside(portal: Portal, eye: Vec3): Vec3 {
  const radius = (portal.mouth ?? 0) + PORTAL.eyeSlack;
  const offset = sub(eye, portal.origin);
  const away = Math.sqrt(dot(offset, offset));
  return portal.mouth === undefined || away >= radius || away === 0 ? eye : add(portal.origin, scale(offset, radius / away));
}

export function eyeThroughOpening(portal: Portal, target: Vec3, eye: Vec3): Vec3 {
  const near = inPortal(portal, target);
  const far = inPortal(portal, eye);
  if (near[2] >= 0) return eye;
  const share = Math.min(1, near[2] / (near[2] - Math.max(0, far[2])));
  const across = near[0] + (far[0] - near[0]) * share;
  const above = near[1] + (far[1] - near[1]) * share;
  const squeeze = clamped(-near[2] / PORTAL.eyeSqueezeMetres, 0, 1);
  const { widest, lowest, highest } = roomForEye(portal, Math.max(0, far[2]));
  const through: Vec3 = [clamped(across, -widest, widest), clamped(above, lowest, highest), 0];
  const span = distanceBetween(target, eye);
  const lined = add(target, scale(normalize(sub(placeIn(portal, through), target)), span));
  const eased: Vec3 = [eye[0] + (lined[0] - eye[0]) * squeeze, eye[1] + (lined[1] - eye[1]) * squeeze, eye[2] + (lined[2] - eye[2]) * squeeze];
  return add(target, scale(normalize(sub(eased, target)), span));
}

export function facesViewer(portal: Portal, eye: Vec3): boolean {
  return inPortal(portal, eye)[2] > 0;
}

export function movedAhead([x, y, z, w]: Plane, metres: number): Plane {
  return [x, y, z, w - metres];
}

export function clipPlaneOf(portal: Portal): Plane {
  return [portal.normal[0], portal.normal[1], portal.normal[2], -dot(portal.normal, portal.origin) - aheadOf(portal)];
}

export function portalProbes(portal: Portal): Vec3[] {
  const reach = [-0.9, 0, 0.9];
  return reach.flatMap((y) => reach.map((x) => placeIn(portal, [(x * portal.width) / 2, (y * portal.height) / 2, 0])));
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
  return [-1, 1].flatMap((y) => [-1, 1].map((x) => placeIn(portal, [x * halfWidth, y * halfHeight, 0])));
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

const MOUTH_FILLS_THE_VIEW = 2;
const MOUTH_BENDS_WITHIN = 1.6;

function mouthInFrustum({ origin, mouth = 0 }: Portal, eye: Vec3, viewProjection: ArrayLike<number>): boolean {
  const row = (index: number): Vec3 => [viewProjection[index]!, viewProjection[4 + index]!, viewProjection[8 + index]!];
  const ahead = row(3);
  const offset = sub(origin, eye);
  const reach = mouth * MOUTH_BENDS_WITHIN;
  const edges = [row(0), row(1)].flatMap((side) => [add(ahead, side), sub(ahead, side)]);
  return [ahead, ...edges].every((edge) => dot(edge, offset) > -reach * Math.sqrt(dot(edge, edge)));
}

export function portalSeen(portal: Portal, eye: Vec3, viewProjection: ArrayLike<number>, sight: Sight): boolean {
  if (!facesViewer(portal, eye) || distanceBetween(portal.origin, eye) > PORTAL.farthestSeen) return false;
  const probes = portalProbes(portal);
  if (!(portal.mouth === undefined ? inFrustum(viewProjection, probes) : mouthInFrustum(portal, eye, viewProjection))) return false;
  if (portal.mouth !== undefined && distanceBetween(portal.origin, eye) < portal.mouth * MOUTH_FILLS_THE_VIEW) return true;
  return probes.some((probe) => projected(viewProjection, probe)[2] > 0 && sight.clear(eye, add(probe, scale(portal.normal, PORTAL.sightClearance))));
}

export function eyeHasLeft(exit: Portal, eye: Vec3): boolean {
  return inPortal(exit, eye)[2] > PORTAL.thickness;
}

export function eyeHasReturned(exit: Portal, eye: Vec3): boolean {
  return inPortal(exit, eye)[2] < -(reachesOut(exit) + PORTAL.eyeSlack);
}

export function solidGround(planet: Planet): Solid {
  return (point) => solidAt(planet, point);
}

export type DoorOpening = PortalSize & Pick<Portal, 'openness' | 'isClosing'>;

export interface PortalPair {
  readonly near: Portal;
  readonly far: Portal;
}

export interface Crossing {
  readonly entry: Portal;
  readonly exit: Portal;
}

export function backOf(portal: Portal): Portal {
  return { ...portal, right: scale(portal.right, -1), normal: scale(portal.normal, -1) };
}

export function doorwaysOf(pair: PortalPair, at: Vec3): readonly Crossing[] {
  if (pair.near.mouth !== undefined && pair.far.mouth !== undefined) return [mouthsFacing(pair.near, pair.far, at), mouthsFacing(pair.far, pair.near, at)];
  const fronts: readonly Crossing[] = [{ entry: pair.near, exit: pair.far }, { entry: pair.far, exit: pair.near }];
  if (pair.near.isPlain && pair.far.isPlain) return fronts;
  const [nearBack, farBack] = [backOf(pair.near), backOf(pair.far)];
  return [
    ...fronts,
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
