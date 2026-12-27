/** @central Everything that passes through a portal is listed here. The being and the camera are separate travellers: each has a list of carriers, one per piece of state that holds world positions or directions. To make something new survive a crossing, add a carrier to the right list where the travel is created. The eye changes sides a little before it reaches the surface, because its near plane would cut the surface first; until it has come out of the exit, the arch around it shows no window. An eye that swings past the exit beside its arch has gone round it and stays in its world. Through a door without return the eye goes once: wherever it swings afterwards, it stays on the far side. */
import { add, mix, scale, sub, type Vec3 } from '../engine/math/index.ts';
import { carriedWalker, type WalkerState } from '../engine/physics/index.ts';
import { type Crossing, crossingOf, doorwaysOf, eyeHasLeft, eyeHasPassed, eyeHasReturned, eyeKeptOutside, eyeLeading, eyeThroughOpening, inDoorway, inHole, inPortal, isPassable, opened, type Passage, passageThrough, PORTAL, type Portal, type PortalPair, reversed, type Sight } from '../engine/world/index.ts';
import { type CameraPose, carriedCamera } from './follow-camera.ts';

export type Carrier = (passage: Passage) => void;

export interface Travellers {
  readonly being: readonly Carrier[];
  readonly camera: readonly Carrier[];
}

export interface Followed {
  readonly walker: WalkerState;
  readonly heading: Vec3;
}

export interface PortalTravel {
  readonly lag: () => Crossing | null;
  readonly emergingFrom: () => Portal | null;
  readonly rejoin: () => void;
  readonly beingMoved: (before: Vec3, after: Vec3) => void;
  readonly followed: (walker: WalkerState, heading: Vec3) => Followed;
  readonly catchUp: () => void;
  readonly squeezedEye: (pose: CameraPose, seconds: number, held?: number) => Vec3;
  readonly cameraMoved: (eye: Vec3, being: Vec3) => void;
  readonly inBeingSpace: (pose: CameraPose) => CameraPose;
}

export function sightThrough(sight: Sight, lagNow: () => Crossing | null, behind: () => Sight = () => sight): Sight {
  const clearShare = (from: Vec3, to: Vec3): number => {
    const lag = lagNow();
    const beyond = lag ? -inPortal(lag.entry, from)[2] : 0;
    if (!lag || beyond <= 0) return (lag ? behind() : sight).clearShare(from, to);
    const before = Math.max(0, inPortal(lag.entry, to)[2]);
    const share = beyond / (beyond + before);
    const opening = before > 0 ? mix(from, to, share) : to;
    const passage = passageThrough(lag.entry, lag.exit);
    const inside = sight.clearShare(passage.point(from), passage.point(opening));
    if (inside < 1) return inside * share;
    const outside = behind().clearShare(opening, to);
    return outside < 1 ? share + (1 - share) * outside : 1;
  };
  return { clear: (from, to) => clearShare(from, to) === 1, clearShare };
}

const UNSQUEEZED: Vec3 = [0, 0, 0];

export function createPortalTravel(pairNow: () => PortalPair | null, travellers: Travellers, hasNoReturn: () => boolean = () => false): PortalTravel {
  let lag: Crossing | null = null;
  let emerging: Crossing | null = null;
  let squeeze: Vec3 = UNSQUEEZED;
  const send = (carriers: readonly Carrier[], passage: Passage): void => carriers.forEach((carry) => carry(passage));
  const carryCamera = (through: Crossing): void => {
    const passage = passageThrough(through.entry, through.exit);
    send(travellers.camera, passage);
    squeeze = passage.direction(squeeze);
    emerging = through;
    lag = lag ? null : reversed(through);
  };
  const isStillOpen = ({ entry, exit }: Crossing): boolean => {
    const pair = pairNow();
    return pair !== null && isPassable(pair) && [pair.near, pair.far].every(({ origin }) => origin === entry.origin || origin === exit.origin);
  };
  const besideMouths = (eye: Vec3, target: Vec3): Vec3 => {
    const pair = pairNow();
    if (!pair || hasNoReturn()) return eye;
    const mouths = doorwaysOf(pair, eye).map(({ entry }) => opened(entry)).filter((entry) => entry.mouth !== undefined && !inDoorway(entry, target));
    return mouths.reduce((kept, entry) => eyeKeptOutside(entry, kept), eye);
  };
  const doorwayAt = (eye: Vec3, being: Vec3): Crossing | null => {
    if (!lag && hasNoReturn()) return null;
    if (emerging) return isStillOpen(emerging) && eyeHasReturned(emerging.exit, eye) && inHole(emerging.exit, eye) ? reversed(emerging) : null;
    if (lag) return eyeHasPassed(lag.entry, eye) ? lag : null;
    const pair = pairNow();
    return pair && eyeLeading(pair, eye, being);
  };
  return {
    lag: () => lag,
    emergingFrom: () => emerging && emerging.exit,
    rejoin: () => {
      lag = null;
      emerging = null;
      squeeze = UNSQUEEZED;
    },
    catchUp: () => {
      if (!lag) return;
      carryCamera(lag);
      emerging = null;
    },
    beingMoved: (before, after) => {
      const pair = pairNow();
      const crossed = pair && crossingOf(pair, before, after);
      const crossing = crossed && lag?.exit.mouth !== undefined && lag.exit.origin === crossed.entry.origin ? reversed(lag) : crossed;
      if (!crossing) return;
      send(travellers.being, passageThrough(crossing.entry, crossing.exit));
      lag = lag ? null : crossing;
    },
    followed: (walker, heading) => {
      if (!lag) return { walker, heading };
      const back = passageThrough(lag.exit, lag.entry);
      return { walker: carriedWalker(walker, back), heading: back.direction(heading) };
    },
    squeezedEye: (pose, seconds, held = 1) => {
      squeeze = lag ? sub(eyeThroughOpening(lag.entry, pose.target, pose.eye), pose.eye) : scale(squeeze, Math.exp(-PORTAL.eyeReleaseRate * seconds));
      if (!lag && !emerging) squeeze = sub(besideMouths(add(pose.eye, squeeze), pose.target), pose.eye);
      squeeze = scale(squeeze, held);
      return add(pose.eye, squeeze);
    },
    cameraMoved: (eye, being) => {
      const through = doorwayAt(eye, being);
      if (through) carryCamera(through);
      else if (emerging && (eyeHasLeft(emerging.exit, eye) || eyeHasReturned(emerging.exit, eye))) emerging = null;
    },
    inBeingSpace: (pose) => (lag ? carriedCamera(pose, passageThrough(lag.entry, lag.exit)) : pose),
  };
}
