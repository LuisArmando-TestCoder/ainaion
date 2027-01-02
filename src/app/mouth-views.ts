/** @central What has to be drawn to look into a wormhole. The look through the middle of the ball is one wide view beyond, drawn for the bent rays that need it; everything the rim gathers, from both worlds, comes from two globes: six square views around each mouth. mouth-pass.ts decides which one of these views is drawn in a frame, so a mouth never costs more than one view beyond, like any other portal. The globes stand still while somebody steps through, so the wide view opens up then and holds the whole being. While the being is close, the wide view becomes that of a flat door (`straightness`): an eye standing as far behind the other mouth as the real one stands before this one, with the land between cut away. */
import { type FrameView, type MouthShown, type PortalWindow } from '../engine/gpu/index.ts';
import { add, distanceBetween, invert, lookAt, type Mat4, mix, multiply, normalize, perspectiveReversedInfinite, scale, smoothstep, sub, type Vec3 } from '../engine/math/index.ts';
import { bendingTable, clipPlaneOf, type Crossing, type FarLook, farLook, flipped, footOf, inPortal, metresAwayFrom, movedAhead, nearOpened, OPEN_SPACE, opened, openingAt, type Passage, passageThrough, PORTAL, reachOf, ringShown, straightForOwnEyes, straightness, WHOLE_SCREEN } from '../engine/world/index.ts';
import type { CameraPose } from './follow-camera.ts';

export const MOUTH_VIEW = { spareStraight: 1.25, spareOpen: 1.01, near: 0.05, widest: 0.9, narrowest: 0.5, wideBelow: 3, narrowFrom: 8, spare: 1.06, whileCrossing: 1.3, crossingWithin: 1, crossingFrom: 2.5 } as const;

const BEING_COUNTS = 2;

interface Lens {
  readonly viewProjection: Mat4;
  readonly inverseViewProjection: Mat4;
  readonly camera: Vec3;
}

interface Face {
  readonly forward: Vec3;
  readonly up: Vec3;
}

const FACES: readonly Face[] = [
  { forward: [1, 0, 0], up: [0, 1, 0] },
  { forward: [-1, 0, 0], up: [0, 1, 0] },
  { forward: [0, 1, 0], up: [0, 0, 1] },
  { forward: [0, -1, 0], up: [0, 0, -1] },
  { forward: [0, 0, -1], up: [0, 1, 0] },
  { forward: [0, 0, 1], up: [0, 1, 0] },
];

function lensAt(eye: Vec3, forward: Vec3, up: Vec3, halfHeight: number, aspect: number): Lens {
  const viewProjection = multiply(perspectiveReversedInfinite(2 * Math.atan(halfHeight), aspect, MOUTH_VIEW.near), lookAt(eye, add(eye, forward), up));
  return { viewProjection, inverseViewProjection: invert(viewProjection), camera: eye };
}

function matrixOf({ point, direction }: Passage): Mat4 {
  return new Float32Array([...direction([1, 0, 0]), 0, ...direction([0, 1, 0]), 0, ...direction([0, 0, 1]), 0, ...point([0, 0, 0]), 1]);
}

function widestFor(turns: number, beingAway: number): number {
  const looking = MOUTH_VIEW.widest + (MOUTH_VIEW.narrowest - MOUTH_VIEW.widest) * smoothstep(MOUTH_VIEW.wideBelow, MOUTH_VIEW.narrowFrom, turns);
  return MOUTH_VIEW.whileCrossing + (looking - MOUTH_VIEW.whileCrossing) * smoothstep(MOUTH_VIEW.crossingWithin, MOUTH_VIEW.crossingFrom, beingAway);
}

export interface LooksInto {
  readonly view: FrameView;
  readonly there: FrameView;
  readonly seen: Crossing;
  readonly passing: Crossing | null;
  readonly door: Crossing;
  readonly camera: CameraPose;
  readonly aspect: number;
  readonly being: Vec3;
  readonly isBeingBeyond: boolean;
  readonly ownEyes: number;
}

const blended = (bent: number, straight: number, share: number): number => (share === 0 ? bent : share === 1 ? straight : bent + (Math.min(straight, 2) - bent) * share);

const middleOf = (feet: Vec3): Vec3 => add(feet, scale(normalize(feet), PORTAL.walkerMiddle));

function straightened(look: FarLook, { point, direction }: Passage, eye: Vec3, forward: Vec3, share: number): FarLook {
  return { eye: mix(look.eye, point(eye), share), forward: normalize(mix(look.forward, direction(forward), share)), turns: look.turns + (1 - look.turns) * share };
}

let table: Float32Array<ArrayBuffer> | undefined;

export function windowIntoMouth({ view, there, seen, passing, door, camera, aspect, being, isBeingBeyond, ownEyes }: LooksInto): PortalWindow {
  table ??= bendingTable();
  const { eye, target, fieldOfView } = camera;
  const [entry, exit] = [opened(seen.entry), opened(seen.exit)];
  const radius = Math.max(entry.mouth ?? 0, 0.01);
  const beingAway = Math.min(...[entry, exit].map(({ origin }) => distanceBetween(origin, being)));
  const onward = passageThrough(door.entry, door.exit);
  const share = Math.max(straightness(door.entry, eye, isBeingBeyond ? 'beyond' : middleOf(being)), ownEyes * straightForOwnEyes(metresAwayFrom(entry, eye)));
  const opening = isBeingBeyond ? (1 - ownEyes) * share * openingAt(metresAwayFrom(exit, middleOf(being)), metresAwayFrom(entry, eye)) : 0;
  const reach = (1 - share) * reachOf(Math.min(metresAwayFrom(entry, eye), BEING_COUNTS * (beingAway - radius)));
  const span = sub(target, eye);
  const forward = add([0, 0, 0], span.map((value) => value / Math.hypot(...span)) as unknown as Vec3);
  const look = straightened(farLook(table, entry, exit, radius, eye, forward, reach), onward, eye, forward, share);
  const screenHalf = Math.tan(fieldOfView / 2);
  const spare = blended(MOUTH_VIEW.spare, MOUTH_VIEW.spareStraight + (MOUTH_VIEW.spareOpen - MOUTH_VIEW.spareStraight) * opening, share);
  const halfHeight = Math.min(blended(widestFor(look.turns, beingAway - radius), Infinity, share), screenHalf * look.turns * spare);
  const front = lensAt(look.eye, look.forward, mix(exit.up, onward.direction(camera.up), share), halfHeight, aspect);
  const clip = door.exit.isBacked ? movedAhead(clipPlaneOf(door.exit), -radius) : share === 0 ? OPEN_SPACE : movedAhead(clipPlaneOf(door.exit), -2 * radius * (1 - share) - nearOpened(opening) * (distanceBetween(entry.origin, eye) + radius));
  const beyond = { ...there, portals: [], window: undefined, clip: OPEN_SPACE, centre: isBeingBeyond ? being : footOf(exit) };
  const passage = passing && passageThrough(passing.entry, passing.exit);
  const passingLens = (): Lens => {
    const viewProjection = multiply(front.viewProjection, matrixOf(passage!));
    return { viewProjection, inverseViewProjection: invert(viewProjection), camera: passageThrough(passing!.exit, passing!.entry).point(front.camera) };
  };
  const figureBeyond = (): FrameView['figure'] => {
    if (isBeingBeyond) return { ...front, clip: opening > 0 ? OPEN_SPACE : clipPlaneOf(seen.exit) };
    return passing && inPortal(passing.entry, eye)[2] <= 0 ? { ...passingLens(), clip: flipped(clipPlaneOf(passing.entry)) } : undefined;
  };
  const mouth: MouthShown = {
    entry,
    exit,
    radius,
    reach,
    bending: table,
    front: front.viewProjection,
    fineness: halfHeight / screenHalf / look.turns,
    spans: radius / (screenHalf * distanceBetween(entry.origin, eye)),
    turns: look.turns,
    straight: { share, opening, ring: ringShown(share, distanceBetween(entry.origin, eye) / radius), through: matrixOf(onward) },
    isUrgent: passing !== null || isBeingBeyond || share > 0.5,
    face: (side, index) => {
      const { forward: ahead, up } = FACES[index]!;
      const isFar = side === 'far';
      const lens = lensAt((isFar ? exit : entry).origin, ahead, up, 1, 1);
      const figure = isFar && isBeingBeyond ? { ...lens, clip: OPEN_SPACE } : undefined;
      return isFar ? { ...beyond, ...lens, walker: isBeingBeyond ? being : view.walker, figure } : { ...view, ...lens, clip: OPEN_SPACE, portals: [], window: undefined, figure };
    },
  };
  return {
    portal: view.portals.findIndex(({ origin }) => origin === seen.entry.origin),
    region: WHOLE_SCREEN,
    beyond: { ...beyond, ...front, clip, walker: isBeingBeyond ? being : passage ? passage.point(view.walker) : view.walker, figure: figureBeyond() },
    mouth,
  };
}
