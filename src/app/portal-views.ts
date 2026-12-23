/** @central How portals change what is drawn. Given the plain main view, this decides which portal shows a window, what the view beyond contains, where the being is clipped, and what the picture is while the camera still lags behind the being. All portal view rules live here; the renderer only draws the views it is handed. */
import { type BodyPose } from '../engine/body/index.ts';
import { type FrameView, type PortalWindow } from '../engine/gpu/index.ts';
import { add, dot, invert, lookAt, multiply, normalize, perspectiveReversedInfinite, scale, type Vec3 } from '../engine/math/index.ts';
import { clipPlaneOf, type Crossing, doorwaysOf, flipped, inDoorway, inPortal, isOpen, OPEN_SPACE, type Passage, passageThrough, PORTAL, type Portal, type PortalPair, portalSeen, screenRegionOf, type Sight } from '../engine/world/index.ts';
import type { CameraPose } from './follow-camera.ts';

export const NEAR = 0.05;
export const PORTAL_VIEW = { coarsestShare: 0.35, finestShare: 0.6 } as const;

export interface Gateways {
  readonly pair: PortalPair | null;
  readonly arches: readonly Portal[];
  readonly sight: Sight;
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

export function lensOf(camera: CameraPose, aspect: number): Lens {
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
  if (!pair || !isOpen(pair)) return null;
  const waist = middleOf(walker);
  const entering = (portal: Portal): boolean => inDoorway(portal, waist) && inPortal(portal, waist)[2] > 0;
  return doorwaysOf(pair).find((doorway) => entering(doorway.entry)) ?? null;
}

const sameFace = (one: Portal, other: Portal): boolean => one.origin === other.origin && dot(one.normal, other.normal) > 0;

function shareOf(detail: number): number {
  return PORTAL_VIEW.coarsestShare + (PORTAL_VIEW.finestShare - PORTAL_VIEW.coarsestShare) * detail;
}

function seenPortal(view: FrameView, eye: Vec3, gateways: Gateways): Crossing | null {
  const [near, far] = view.portals;
  if (!near || !far) return null;
  return doorwaysOf({ near, far }).find((doorway) => portalSeen(doorway.entry, eye, view.viewProjection, gateways.sight)) ?? null;
}

type Beyond = Pick<FrameView, 'walker' | 'centre' | 'figure'>;

function windowThrough(view: FrameView, shot: Shot, seen: Crossing, beyond: Beyond): PortalWindow {
  const lens = lensOf(cameraBeyond(shot.camera, seen.entry, seen.exit), shot.aspect);
  return {
    portal: view.portals.findIndex(({ origin }) => origin === seen.entry.origin),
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
  const isPassing = doorway !== null && sameFace(doorway.entry, seen.entry);
  const window = windowThrough(view, shot, seen, {
    walker: isPassing ? passageThrough(seen.entry, seen.exit).point(view.walker) : view.walker,
    centre: foot,
    figure: isPassing ? { ...lens, clip: flipped(clipPlaneOf(seen.entry)) } : undefined,
  });
  return { ...view, figure, window };
}

function laggingView(view: FrameView, shot: Shot, lag: Crossing, gateways: Gateways): FrameView {
  const real = view.walker;
  const seenFrom = passageThrough(lag.exit, lag.entry).point(real);
  const lens = lensOf(cameraBeyond(shot.camera, lag.entry, lag.exit), shot.aspect);
  const behind: FrameView = { ...view, walker: seenFrom, centre: seenFrom, figure: { ...lens, clip: flipped(clipPlaneOf(lag.exit)) } };
  if (!portalSeen(lag.entry, shot.camera.eye, view.viewProjection, gateways.sight)) return behind;
  return { ...behind, window: windowThrough(behind, shot, lag, { walker: real, centre: real, figure: { ...lens, clip: clipPlaneOf(lag.exit) } }) };
}

export function withPortals(view: FrameView, shot: Shot, gateways: Gateways): FrameView {
  return shot.lag ? laggingView(view, shot, shot.lag, gateways) : togetherView(view, shot, gateways);
}
