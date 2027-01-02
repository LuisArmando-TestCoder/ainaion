import { CAMERA_PROFILES, FULL_SPEED, mixProfiles, type CameraPose, createCameraRig, createCameraStack, DISTANCE_UNIT, keepingOff, type Occluder, type PitchReach, pitchReach } from '../engine/camera/index.ts';
import { add, normalize, scale, type Vec3 } from '../engine/math/index.ts';
import { isDown, type WalkerState } from '../engine/physics/index.ts';
import { type Passage, PLANET, ROOT_SPACE, type Sight } from '../engine/world/index.ts';

export type { CameraPose };

export function carriedCamera(camera: CameraPose, passage: Passage): CameraPose {
  return { ...camera, eye: passage.point(camera.eye), target: passage.point(camera.target), up: passage.direction(camera.up) };
}

export interface CameraIntent {
  readonly heading: Vec3;
  readonly yaw: number;
  readonly pitch: number;
  readonly zoom: number;
  readonly resting: boolean;
  readonly gliding?: boolean;
  readonly ridesAt?: number | undefined;
  readonly fallsBy?: Vec3 | undefined;
  readonly carriedBy?: Vec3 | undefined;
  readonly isOnColossus?: boolean;
  readonly overSteps?: number;
  readonly seated?: boolean;
  readonly isUnseen?: boolean;
}

export interface FollowCamera {
  readonly update: (walker: WalkerState, intent: CameraIntent, seconds: number) => void;
  readonly snap: () => void;
  readonly carry: (passage: Passage) => void;
  readonly aim: (eye: Vec3) => void;
  readonly quake: (amplitude: number) => void;
  readonly look: (pose: CameraPose) => void;
  readonly pose: () => CameraPose;
  readonly reach: () => PitchReach;
  readonly states: () => readonly string[];
}

const zoomAbovePlanet = (radiiAboveGround: number): number => (PLANET.radius * radiiAboveGround) / DISTANCE_UNIT;
export const FARTHEST_ZOOM = zoomAbovePlanet(3.2);
export const NEAREST_ZOOM = 0.5;
const SPACE_ENTER_ZOOM = 12;
const VOLUNA_ZOOMS_BY = (ROOT_SPACE.radius / PLANET.radius) * 0.9;
export const zoomOverVoluna = (zoom: number): number => (zoom <= SPACE_ENTER_ZOOM ? zoom : SPACE_ENTER_ZOOM + (zoom - SPACE_ENTER_ZOOM) * VOLUNA_ZOOMS_BY);
const AIRBORNE_SECONDS = 0.25;
const LANDING_SECONDS = 0.7;
const ZOOM_RATE = 0.9;
const FOOTSTEP_KICK = 0.012;
const KEEPS_OFF_THE_GROUND = 0.25;
const LANDING_KICK_PER_SPEED = 0.03;
const NOTHING_BETWEEN: Occluder = () => 1;

export function createFollowCamera(sight: Sight, startZoom: number): FollowCamera {
  const stack = createCameraStack('walk');
  const rig = createCameraRig();
  const occluder = keepingOff(sight.clearShare, KEEPS_OFF_THE_GROUND);
  let zoom = startZoom;
  let airborne = 0;
  let rush = 0;
  let landing = 0;
  let lastFallSpeed = 0;
  let lastPhase = 0;
  let settleNext = true;
  let wasUnseen = false;
  let current: CameraPose = { eye: [0, 0, 500], target: [0, 0, 0], up: [0, 1, 0], fieldOfView: CAMERA_PROFILES.walk.fieldOfView };

  const reactToBody = (walker: WalkerState, isCarried: boolean, seconds: number): void => {
    if (isCarried) [airborne, landing, lastFallSpeed, lastPhase] = [0, 0, 0, walker.phase];
    if (isCarried) return;
    airborne = walker.grounded ? 0 : airborne + seconds;
    if (walker.grounded && lastFallSpeed > 1) {
      landing = LANDING_SECONDS;
      rig.kick(lastFallSpeed * LANDING_KICK_PER_SPEED);
    }
    landing = Math.max(0, landing - seconds);
    const stepped = Math.floor(walker.phase * 2) !== Math.floor(lastPhase * 2);
    if (walker.grounded && stepped && Math.abs(walker.speed) > 0.1) rig.kick(FOOTSTEP_KICK);
    lastFallSpeed = walker.fallSpeed;
    lastPhase = walker.phase;
  };

  return {
    update: (walker, intent, seconds) => {
      const isUnseen = intent.isUnseen === true;
      settleNext ||= wasUnseen && !isUnseen;
      wasUnseen = isUnseen;
      zoom = settleNext ? intent.zoom : zoom + (intent.zoom - zoom) * (1 - Math.exp(-ZOOM_RATE * seconds));
      reactToBody(walker, intent.ridesAt !== undefined, seconds);
      stack.sync('rest', intent.resting && !intent.seated && Math.abs(walker.speed) < 0.05);
      const { fallsBy, carriedBy } = intent;
      const movesWith = fallsBy ?? carriedBy;
      if (movesWith) rig.carry((point) => add(point, movesWith));
      stack.sync('flight', airborne > AIRBORNE_SECONDS && !intent.gliding && !fallsBy);
      stack.sync('landing', landing > 0 || isDown(walker.landing));
      stack.sync('glide', intent.gliding === true);
      stack.sync('ride', intent.ridesAt !== undefined);
      stack.sync('fall', fallsBy !== undefined);
      stack.sync('climb', carriedBy !== undefined);
      stack.sync('colossus', intent.isOnColossus === true);
      stack.sync('seat', intent.seated === true);
      stack.sync('space', zoom > SPACE_ENTER_ZOOM);
      const profile = settleNext ? stack.settle() : stack.update(seconds);
      rush += ((intent.ridesAt ?? 0) - rush) * (1 - Math.exp(-FULL_SPEED.eases * seconds));
      if (settleNext) rig.snap();
      settleNext = false;
      current = rig.update({ anchor: add(walker.position, scale(normalize(walker.position), intent.overSteps ?? 0)), forward: intent.heading, yaw: intent.yaw, pitchOffset: intent.pitch, zoom, profile: mixProfiles(profile, FULL_SPEED.profile, rush) }, isUnseen ? NOTHING_BETWEEN : occluder, seconds);
    },
    snap: () => {
      settleNext = true;
    },
    carry: (passage) => {
      rig.carry(passage.point);
      current = carriedCamera(current, passage);
    },
    aim: (eye) => {
      current = { ...current, eye };
    },
    look: (pose) => {
      current = pose;
    },
    quake: rig.kick,
    pose: () => current,
    reach: () => pitchReach(stack.profile()),
    states: stack.states,
  };
}
