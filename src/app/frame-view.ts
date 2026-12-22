import type { BodyPose } from '../engine/body/anatomy.ts';
import { CAPE_POINTS, CAPE_VERTEX_FLOATS, packCape } from '../engine/body/cape-cloth.ts';
import { boneDualQuaternions } from '../engine/body/skinning.ts';
import { CAPSULE_FLOATS, MOST_CAPSULES, packCapsules } from '../engine/gpu/creature-pass.ts';
import type { FrameView, PortalWindow } from '../engine/gpu/renderer.ts';
import { clipPlaneOf, OPEN_SPACE, passageThrough, portalSeen, screenRegionOf, type Portal, type PortalPair, type Solid } from '../engine/world/portal.ts';
import { creatureCapsules } from '../engine/life/creature-shape.ts';
import { length } from '../engine/math/vec3.ts';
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
}

export interface Shot {
  readonly camera: CameraPose;
  readonly body: BodyPose;
  readonly aspect: number;
  readonly blend: number;
  readonly detail: number;
}

function projectionOf(camera: CameraPose, aspect: number): { viewProjection: Float32Array; inverseViewProjection: Float32Array } {
  const viewProjection = multiply(perspectiveReversedInfinite(camera.fieldOfView, aspect, NEAR), lookAt(camera.eye, camera.target, camera.up));
  return { viewProjection, inverseViewProjection: invert(viewProjection) };
}

export function cameraBeyond(camera: CameraPose, entry: Portal, exit: Portal): CameraPose {
  const passage = passageThrough(entry, exit);
  return { ...camera, eye: passage.point(camera.eye), target: passage.point(camera.target), up: passage.direction(camera.up) };
}

function windowOf(view: FrameView, shot: Shot, gateways: Gateways): PortalWindow | undefined {
  const portals = view.portals;
  const seen = portals.findIndex((portal) => portalSeen(portal, shot.camera.eye, view.viewProjection, gateways.solid));
  if (seen < 0) return undefined;
  const exit = portals[1 - seen]!;
  const beyond = cameraBeyond(shot.camera, portals[seen]!, exit);
  const share = PORTAL_VIEW.coarsestShare + (PORTAL_VIEW.finestShare - PORTAL_VIEW.coarsestShare) * shot.detail;
  return { portal: seen, share, region: screenRegionOf(portals[seen]!, view.viewProjection), beyond: { ...view, ...projectionOf(beyond, shot.aspect), camera: beyond.eye, clip: clipPlaneOf(exit), portals: [], window: undefined } };
}

export function buildFrameView(simulation: Simulation, shot: Shot, sand: Float32Array, ripples: Float32Array, gateways: Gateways): FrameView {
  const { camera, body, aspect, blend } = shot;
  const view = mainView(simulation, camera, body, aspect, sand, ripples, blend, shot.detail, gateways.pair ? [gateways.pair.near, gateways.pair.far] : []);
  return { ...view, window: windowOf(view, shot, gateways) };
}

function mainView(simulation: Simulation, camera: CameraPose, body: BodyPose, aspect: number, sand: Float32Array, ripples: Float32Array, blend: number, detail: number, portals: readonly Portal[]): FrameView {
  const seconds = simulation.seconds();
  const { viewProjection, inverseViewProjection } = projectionOf(camera, aspect);
  const creatureCapsuleCount = packCapsules(simulation.creatures().flatMap(creatureCapsules), capsules);
  return {
    viewProjection,
    inverseViewProjection,
    detail,
    clip: OPEN_SPACE,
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
