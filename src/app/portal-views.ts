/** @central How portals change what is drawn. Given the plain main view, this decides which portal shows a window, what the view beyond contains, where the being is clipped, and what the picture is while the camera still lags behind the being. At a round mouth he is never cut where the door stands: he is drawn whole until he is WHOLE_WITHIN metres beyond, over the ball he reaches into, and beyond that only where the ball's picture can show him: a part that reaches out past the ball's outline, as a head does in a high jump, stays drawn. When both doors of a pair stand in the picture, the one that less stands in front of shows the window. All portal view rules live here; the renderer only draws the views it is handed. */
import { type BodyPose, type HandsPose } from '../engine/body/index.ts';
import { type Ball, type CastingRod, type FrameView, type PortalWindow, type WhiteSide } from '../engine/gpu/index.ts';
import { add, anyPerpendicular, dot, invert, lookAt, multiply, normalize, perspectiveReversedInfinite, scale, type Vec3 } from '../engine/math/index.ts';
import { clearLinesTo, clipPlaneOf, type Crossing, doorwaysOf, flipped, footOf, inDoorway, inPortal, isBehindLand, isPassable, movedAhead, OPEN_SPACE, opened, passageThrough, PORTAL, type Portal, type PortalPair, portalSeen, screenRegionOf, type Sight, type Solid, turnedToward, type ViewingLens } from '../engine/world/index.ts';
import { type CameraPose, carriedCamera } from './follow-camera.ts';
import { windowIntoMouth } from './mouth-views.ts';

export const NEAR = 0.05;
const ROOM_SUN_ASIDE = 0.7;
const WHOLE_WITHIN = 1.2;
const JUST_OUTSIDE = 0.002;
const DRAWN_BETWEEN_STEPS = 0.4;

export interface RoomSeen extends Pick<WhiteSide, 'floor' | 'seconds'> {
  readonly holdsCamera: boolean;
}

export interface Gateways {
  readonly pair: PortalPair | null;
  readonly arches: readonly Portal[];
  readonly sight: Pick<Sight, 'clear'>;
  readonly isLand: Solid;
  readonly room?: RoomSeen | undefined;
}

export interface Shot {
  readonly camera: CameraPose;
  readonly body: BodyPose;
  readonly hands?: HandsPose;
  readonly rods?: readonly CastingRod[];
  readonly aspect: number;
  readonly blend: number;
  readonly span: number;
  readonly detail: number;
  readonly lag: Crossing | null;
  readonly emergingFrom: Portal | null;
  readonly ownBodyShown: number;
  readonly onlooker?: Vec3 | undefined;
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

export function cameraBeyond(camera: CameraPose, entry: Portal, exit: Portal): CameraPose {
  return carriedCamera(camera, passageThrough(entry, exit));
}

export function lensesOf(camera: CameraPose, aspect: number, pair: PortalPair | null): readonly ViewingLens[] {
  const lens = lensOf(camera, aspect);
  const seen = pair && isPassable(pair) ? doorwaysOf(pair, camera.eye).filter(({ entry }) => portalSeen(entry, lens)) : [];
  return [lens, ...seen.map(({ entry, exit }) => lensOf(cameraBeyond(camera, entry, exit), aspect))];
}

const middleOf = (feet: Vec3): Vec3 => add(feet, scale(normalize(feet), PORTAL.walkerMiddle));

export function doorwayOf(pair: PortalPair | null, walker: Vec3): Crossing | null {
  if (!pair || !isPassable(pair)) return null;
  const waist = middleOf(walker);
  const entering = (portal: Portal): boolean => inDoorway(opened(portal), waist) && inPortal(portal, waist)[2] > 0;
  return doorwaysOf(pair, walker).find((doorway) => entering(doorway.entry)) ?? null;
}

const sameFace = (one: Portal, other: Portal): boolean => one.origin === other.origin && (one.mouth !== undefined || dot(one.normal, other.normal) > 0);

function leastHidden(doorways: readonly Crossing[], eye: Vec3, sight: Gateways['sight']): Crossing {
  const lines = doorways.map(({ entry }) => clearLinesTo(entry, eye, sight));
  return doorways[lines.indexOf(Math.max(...lines))]!;
}

function seenPortal(view: FrameView, { camera: { eye }, emergingFrom }: Shot, { sight, isLand }: Gateways): Crossing | null {
  const [near, far] = view.portals;
  if (!near || !far || near.openness === 0) return null;
  const isHidden = ({ entry }: Crossing): boolean => clearLinesTo(entry, eye, sight) === 0 && isBehindLand(entry, eye, isLand);
  const seen = doorwaysOf({ near, far }, eye).filter((doorway) => (doorway.entry.mouth !== undefined || doorway.entry.origin !== emergingFrom?.origin) && portalSeen(doorway.entry, { ...view, camera: eye }) && !isHidden(doorway));
  return seen.length > 1 ? leastHidden(seen, eye, sight) : (seen[0] ?? null);
}

const ballOf = ({ origin: [x, y, z], mouth = 0 }: Portal): Ball => [x, y, z, mouth];

function doorFacing({ portals: [near, far], walker }: FrameView, seen: Crossing): Crossing {
  return doorwaysOf({ near: near!, far: far! }, middleOf(walker)).find(({ entry }) => entry.origin === seen.entry.origin) ?? seen;
}

type Beyond = Pick<FrameView, 'walker' | 'centre' | 'figure'>;

interface Sides {
  readonly here: FrameView;
  readonly there: FrameView;
}

function windowThrough({ here: view, there }: Sides, shot: Shot, seen: Crossing, beyond: Beyond): PortalWindow {
  const lens = lensOf(cameraBeyond(shot.camera, seen.entry, seen.exit), shot.aspect);
  return {
    portal: view.portals.findIndex(({ origin }) => origin === seen.entry.origin),
    region: screenRegionOf(seen.entry, view.viewProjection),
    beyond: { ...there, ...lens, clip: clipPlaneOf(seen.exit), portals: [], window: undefined, ...beyond },
  };
}

function lensIn(view: FrameView): Lens {
  return { viewProjection: view.viewProjection, inverseViewProjection: view.inverseViewProjection, camera: view.camera };
}

function togetherView({ here: view, there }: Sides, shot: Shot, gateways: Gateways): FrameView {
  const lens = lensIn(view);
  const doorway = doorwayOf(gateways.pair, view.walker);
  const seen = seenPortal(view, shot, gateways);
  const figure = { ...lens, clip: doorway ? clipPlaneOf(doorway.entry) : OPEN_SPACE };
  if (!seen) return { ...view, figure };
  const foot = footOf(seen.exit);
  const isPassing = doorway !== null && sameFace(doorway.entry, seen.entry);
  if (seen.entry.mouth !== undefined) {
    const whole = { ...lens, clip: OPEN_SPACE, ball: ballOf(seen.entry) };
    return { ...view, clip: OPEN_SPACE, figure: whole, window: windowIntoMouth({ view: { ...view, figure: whole }, there, seen, passing: isPassing ? doorway : null, door: doorFacing(view, seen), camera: shot.camera, aspect: shot.aspect, being: view.walker, isBeingBeyond: false, ownEyes: 1 - shot.ownBodyShown }) };
  }
  const window = windowThrough({ here: view, there }, shot, seen, {
    walker: isPassing ? passageThrough(seen.entry, seen.exit).point(view.walker) : view.walker,
    centre: foot,
    figure: isPassing ? { ...lens, clip: flipped(clipPlaneOf(seen.entry)) } : undefined,
  });
  return { ...view, figure, window };
}

function laggingView({ here: view, there }: Sides, shot: Shot, lag: Crossing): FrameView {
  const real = view.walker;
  const seenFrom = passageThrough(lag.exit, lag.entry).point(real);
  const lens = lensOf(cameraBeyond(shot.camera, lag.entry, lag.exit), shot.aspect);
  const behind: FrameView = { ...view, walker: seenFrom, centre: seenFrom, figure: { ...lens, clip: flipped(clipPlaneOf(lag.exit)) } };
  if (lag.entry.mouth !== undefined) {
    const middle = passageThrough(lag.entry, lag.exit).point(lag.entry.origin);
    const figure = { ...lens, clip: movedAhead(flipped(clipPlaneOf(lag.exit)), -WHOLE_WITHIN), ball: ballOf({ ...lag.entry, origin: middle }) };
    return { ...behind, figure, window: windowIntoMouth({ view: { ...behind, figure }, there, seen: { entry: lag.entry, exit: lag.exit }, passing: null, door: lag, camera: shot.camera, aspect: shot.aspect, being: real, isBeingBeyond: true, ownEyes: 1 - shot.ownBodyShown }) };
  }
  if (!portalSeen(lag.entry, { ...view, camera: shot.camera.eye })) return behind;
  return { ...behind, window: windowThrough({ here: behind, there }, shot, lag, { walker: real, centre: real, figure: { ...lens, clip: clipPlaneOf(lag.exit) } }) };
}

const inTheRoom = (view: FrameView, { floor, seconds }: RoomSeen, isBeyond: boolean): FrameView => {
  const up: Vec3 = [floor[0], floor[1], floor[2]];
  return { ...view, white: { floor, seconds, isBeyond }, sun: normalize(add(up, scale(anyPerpendicular(up), ROOM_SUN_ASIDE))) };
};

function sidesOf(view: FrameView, room: RoomSeen | undefined): Sides {
  if (!room) return { here: view, there: view };
  return room.holdsCamera ? { here: inTheRoom(view, room, false), there: view } : { here: view, there: inTheRoom(view, room, true) };
}

function beforeTheSurface(camera: CameraPose, mouths: readonly Portal[]): CameraPose {
  const out = mouths.reduce<Vec3>((moved, mouth) => {
    const door = turnedToward(mouth, add(camera.eye, moved));
    const deep = -inPortal(door, add(camera.eye, moved))[2];
    return mouth.mouth !== undefined && deep > -JUST_OUTSIDE && deep < DRAWN_BETWEEN_STEPS ? add(moved, scale(door.normal, deep + JUST_OUTSIDE)) : moved;
  }, [0, 0, 0]);
  return { ...camera, eye: add(camera.eye, out), target: add(camera.target, out) };
}

function fromOwnEyes(view: FrameView, shot: Shot, { pair }: Gateways): { readonly view: FrameView; readonly shot: Shot } {
  if (shot.ownBodyShown > 0 || !pair || !isPassable(pair)) return { view, shot };
  const camera = beforeTheSurface(shot.camera, shot.lag ? [shot.lag.entry] : [pair.near, pair.far]);
  return { view: { ...view, ...lensOf(camera, shot.aspect) }, shot: { ...shot, camera } };
}

export function withPortals(plain: FrameView, taken: Shot, gateways: Gateways): FrameView {
  const { view, shot } = fromOwnEyes(plain, taken, gateways);
  const sides = sidesOf(view, gateways.room);
  return shot.lag ? laggingView(sides, shot, shot.lag) : togetherView(sides, shot, gateways);
}
