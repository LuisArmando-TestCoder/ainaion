/** @central Everything that passes through a portal is listed here. The being and the camera are separate travellers: each has a list of carriers, one per piece of state that holds world positions or directions. To make something new survive a crossing, add a carrier to the right list where the travel is created. */
import { type Vec3 } from '../engine/math/index.ts';
import { carriedWalker, type WalkerState } from '../engine/physics/index.ts';
import { type Crossing, crossingOf, eyeHasPassed, eyeThroughOpening, type Passage, passageThrough, type PortalPair } from '../engine/world/index.ts';
import type { CameraPose } from './follow-camera.ts';
import { carriedCamera } from './portal-views.ts';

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
  readonly rejoin: () => void;
  readonly beingMoved: (before: Vec3, after: Vec3) => void;
  readonly followed: (walker: WalkerState, heading: Vec3) => Followed;
  readonly squeezedEye: (pose: CameraPose) => Vec3;
  readonly cameraMoved: (eye: Vec3) => void;
  readonly inBeingSpace: (pose: CameraPose) => CameraPose;
}

export function createPortalTravel(pairNow: () => PortalPair | null, travellers: Travellers): PortalTravel {
  let lag: Crossing | null = null;
  const send = (carriers: readonly Carrier[], passage: Passage): void => carriers.forEach((carry) => carry(passage));
  return {
    lag: () => lag,
    rejoin: () => {
      lag = null;
    },
    beingMoved: (before, after) => {
      const pair = pairNow();
      const crossing = pair && crossingOf(pair, before, after);
      if (!crossing) return;
      send(travellers.being, passageThrough(crossing.entry, crossing.exit));
      lag = lag ? null : crossing;
    },
    followed: (walker, heading) => {
      if (!lag) return { walker, heading };
      const back = passageThrough(lag.exit, lag.entry);
      return { walker: carriedWalker(walker, back), heading: back.direction(heading) };
    },
    squeezedEye: (pose) => (lag ? eyeThroughOpening(lag.entry, pose.target, pose.eye) : pose.eye),
    cameraMoved: (eye) => {
      if (!lag || !eyeHasPassed(lag.entry, eye)) return;
      send(travellers.camera, passageThrough(lag.entry, lag.exit));
      lag = null;
    },
    inBeingSpace: (pose) => (lag ? carriedCamera(pose, passageThrough(lag.entry, lag.exit)) : pose),
  };
}
