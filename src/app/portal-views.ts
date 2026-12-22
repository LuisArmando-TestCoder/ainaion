/** @central How portals change what is drawn. Given the plain main view, this decides which portal shows a window, what the view beyond contains, where the being is clipped, and what the picture is while the camera still lags behind the being. All portal view rules live here; the renderer only draws the views it is handed. */
import { type BodyPose } from '../engine/body/index.ts';
import { type FrameView, type PortalWindow } from '../engine/gpu/index.ts';
import { add, invert, lookAt, multiply, normalize, perspectiveReversedInfinite, scale, type Vec3 } from '../engine/math/index.ts';
import { clipPlaneOf, type Crossing, flipped, inDoorway, inPortal, OPEN_SPACE, type Passage, passageThrough, PORTAL, type Portal, type PortalPair, portalSeen, screenRegionOf, type Solid } from '../engine/world/index.ts';
import type { CameraPose } from './follow-camera.ts';

export const NEAR = 0.05;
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

export function withPortals(view: FrameView, shot: Shot, gateways: Gateways): FrameView {
  return shot.lag ? laggingView(view, shot, shot.lag, gateways) : togetherView(view, shot, gateways);
}
