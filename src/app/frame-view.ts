import type { BodyPose } from '../engine/body/anatomy.ts';
import { CAPE_POINTS, CAPE_VERTEX_FLOATS, packCape } from '../engine/body/cape-cloth.ts';
import { boneDualQuaternions } from '../engine/body/skinning.ts';
import { CAPSULE_FLOATS, MOST_CAPSULES, packCapsules } from '../engine/gpu/creature-pass.ts';
import type { FrameView, PortalWindow } from '../engine/gpu/renderer.ts';
import { clipPlaneOf, flipped, inDoorway, inPortal, OPEN_SPACE, passageThrough, PORTAL, portalSeen, screenRegionOf, type Crossing, type Passage, type Portal, type PortalPair, type Solid } from '../engine/world/portal.ts';
import { creatureCapsules } from '../engine/life/creature-shape.ts';
import { add, length, normalize, scale, type Vec3 } from '../engine/math/vec3.ts';
import { invert, lookAt, multiply, perspectiveReversedInfinite } from '../engine/math/mat4.ts';
import type { Simulation } from '../engine/physics/simulation.ts';
import { MOON, moonPosition } from '../engine/world/sky.ts';
import { TERRAIN } from '../engine/world/terrain-params.ts';
import type { CameraPose } from './follow-camera.ts';

const NEAR = 0.05;
const SUN_INTENSITY = 5.5;
const CLOUD_COVERAGE = 0.6;
const CLOUD_DRIFT = 0.0012;
const capsules = new Float32Array(MOST_CAPSULES * CAPSULE_FLOATS);
const capeShown = new Float32Array(CAPE_POINTS * 3);
const capeVertices = new Float32Array(CAPE_POINTS * CAPE_VERTEX_FLOATS);

function capeBetween(simulation: Simulation, blend: number): Float32Array {
  const before = simulation.cape.before();
  const now = simulation.cape.positions();
  for (let i = 0; i < capeShown.length; i++) capeShown[i] = before[i]! + (now[i]! - before[i]!) * blend;
  return packCape(capeShown, capeVertices);
}

export const PORTAL_VIEW = { coarsestShare: 0.35, finestShare: 0.6 } as const;

export interface Gateways {
  readonly pair: PortalPair | null;
  readonly solid: Solid;
  readonly grassy: (point: Vec3) => boolean;
}

export interface Shot {
  readonly camera: CameraPose;
  readonly body: BodyPose;
  readonly aspect: number;
  readonly blend: number;
  readonly detail: number;
  readonly lag: Crossing | null;
}

interface Lens {
  readonly viewProjection: Float32Array;
  readonly inverseViewProjection: Float32Array;
  readonly camera: Vec3;
}

function lensOf(camera: CameraPose, aspect: number): Lens {
  const viewProjection = multiply(perspectiveReversedInfinite(camera.fieldOfView, aspect, NEAR), lookAt(camera.eye, camera.target, camera.up));
  return { viewProjection, inverseViewProjection: invert(viewProjection), camera: camera.eye };
}

export function carriedCamera(camera: CameraPose, passage: Passage): CameraPose {
  return { ...camera, eye: passage.point(camera.eye), target: passage.point(camera.target), up: passage.direction(camera.up) };
}

export function cameraBeyond(camera: CameraPose, entry: Portal, exit: Portal): CameraPose {
  return carriedCamera(camera, passageThrough(entry, exit));
}

const middleOf = (feet: Vec3): Vec3 => add(feet, scale(normalize(feet), PORTAL.walkerMiddle));
const footOf = (portal: Portal): Vec3 => add(portal.origin, scale(portal.up, PORTAL.sunk - PORTAL.height / 2));

export function doorwayOf(pair: PortalPair | null, walker: Vec3): Crossing | null {
  if (!pair) return null;
  const waist = middleOf(walker);
  const entering = (portal: Portal): boolean => inDoorway(portal, waist) && inPortal(portal, waist)[2] > 0;
  if (entering(pair.near)) return { entry: pair.near, exit: pair.far };
  if (entering(pair.far)) return { entry: pair.far, exit: pair.near };
  return null;
}

function shareOf(detail: number): number {
  return PORTAL_VIEW.coarsestShare + (PORTAL_VIEW.finestShare - PORTAL_VIEW.coarsestShare) * detail;
}

function seenPortal(view: FrameView, eye: Vec3, gateways: Gateways): Crossing | null {
  const [near, far] = view.portals;
  if (!near || !far) return null;
  if (portalSeen(near, eye, view.viewProjection, gateways.solid)) return { entry: near, exit: far };
  if (portalSeen(far, eye, view.viewProjection, gateways.solid)) return { entry: far, exit: near };
  return null;
}

type Beyond = Pick<FrameView, 'walker' | 'grass' | 'figure'>;

function windowThrough(view: FrameView, shot: Shot, seen: Crossing, beyond: Beyond): PortalWindow {
  const lens = lensOf(cameraBeyond(shot.camera, seen.entry, seen.exit), shot.aspect);
  return {
    portal: view.portals.indexOf(seen.entry),
    share: shareOf(shot.detail),
    region: screenRegionOf(seen.entry, view.viewProjection),
    beyond: { ...view, ...lens, clip: clipPlaneOf(seen.exit), portals: [], window: undefined, ...beyond },
  };
}

function lensIn(view: FrameView): Lens {
  return { viewProjection: view.viewProjection, inverseViewProjection: view.inverseViewProjection, camera: view.camera };
}

function togetherView(view: FrameView, shot: Shot, gateways: Gateways): FrameView {
  const lens = lensIn(view);
  const doorway = doorwayOf(gateways.pair, view.walker);
  const seen = seenPortal(view, shot.camera.eye, gateways);
  const figure = { ...lens, clip: doorway ? clipPlaneOf(doorway.entry) : OPEN_SPACE };
  if (!seen) return { ...view, figure };
  const foot = footOf(seen.exit);
  const window = windowThrough(view, shot, seen, {
    walker: passageThrough(seen.entry, seen.exit).point(view.walker),
    grass: gateways.grassy(foot) ? foot : undefined,
    figure: doorway?.entry === seen.entry ? { ...lens, clip: flipped(clipPlaneOf(seen.entry)) } : undefined,
  });
  return { ...view, figure, window };
}

function laggingView(view: FrameView, shot: Shot, lag: Crossing, gateways: Gateways): FrameView {
  const real = view.walker;
  const seenFrom = passageThrough(lag.exit, lag.entry).point(real);
  const lens = lensOf(cameraBeyond(shot.camera, lag.entry, lag.exit), shot.aspect);
  const behind: FrameView = { ...view, walker: seenFrom, grass: seenFrom, figure: { ...lens, clip: flipped(clipPlaneOf(lag.exit)) } };
  if (!portalSeen(lag.entry, shot.camera.eye, view.viewProjection, gateways.solid)) return behind;
  return { ...behind, window: windowThrough(behind, shot, lag, { walker: real, grass: gateways.grassy(real) ? real : undefined, figure: { ...lens, clip: clipPlaneOf(lag.exit) } }) };
}

export function buildFrameView(simulation: Simulation, shot: Shot, sand: Float32Array, ripples: Float32Array, gateways: Gateways): FrameView {
  const { camera, body, aspect, blend } = shot;
  const view = mainView(simulation, camera, body, aspect, sand, ripples, blend, shot.detail, gateways.pair ? [gateways.pair.near, gateways.pair.far] : []);
  return shot.lag ? laggingView(view, shot, shot.lag, gateways) : togetherView(view, shot, gateways);
}

function mainView(simulation: Simulation, camera: CameraPose, body: BodyPose, aspect: number, sand: Float32Array, ripples: Float32Array, blend: number, detail: number, portals: readonly Portal[]): FrameView {
  const seconds = simulation.seconds();
  const { viewProjection, inverseViewProjection } = lensOf(camera, aspect);
  const creatureCapsuleCount = packCapsules(simulation.creatures().flatMap(creatureCapsules), capsules);
  return {
    viewProjection,
    inverseViewProjection,
    detail,
    clip: OPEN_SPACE,
    grass: simulation.walker().position,
    figure: undefined,
    portals,
    window: undefined,
    camera: camera.eye,
    seconds,
    sun: simulation.sun(),
    sunIntensity: SUN_INTENSITY,
    walker: simulation.walker().position,
    moon: moonPosition(seconds),
    moonRadius: MOON.radius,
    cloudDrift: [TERRAIN.windX * seconds * CLOUD_DRIFT, TERRAIN.windY * seconds * CLOUD_DRIFT, TERRAIN.windZ * seconds * CLOUD_DRIFT],
    cloudCoverage: CLOUD_COVERAGE,
    cape: capeBetween(simulation, blend),
    figureBones: boneDualQuaternions(body, simulation.headTurn(), simulation.chestSwell()),
    sand,
    wind: simulation.wind.cells(),
    windAnchor: simulation.wind.anchor(),
    windAloft: length(simulation.wind.aloft()),
    ripples,
    rippleCount: simulation.ripples.pack(seconds, ripples),
    creatureCapsules: capsules,
    creatureCapsuleCount,
  };
}
