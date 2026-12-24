/** @central The white room as a place to be: the being's own simulation on an even floor, and the room that follows it. It runs from the first moment, long before there is a planet, and its being is handed to the world when the world opens. */
import { type BodyPose, boneDualQuaternions } from '../engine/body/index.ts';
import { add, cross, dot, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { createSimulation, type Ground, type Simulation } from '../engine/physics/index.ts';
import type { FigureShape, RoomShadow, RoomShot, WhiteRoomPass } from '../engine/gpu/index.ts';
import { beatAt, FIGURE_GLITCH, FIRST_HOME, isWholeRoomOpen, type Passage, PLANET, presenceAt, type Sight, tearAt } from '../engine/world/index.ts';
import type { CameraPose } from './follow-camera.ts';
import { lensOf } from './portal-views.ts';

const FLOOR: Ground = { under: () => ({ radius: PLANET.radius }) };
export const OPEN_SIGHT: Sight = { clearShare: () => 1, clear: () => true };
export const ROOM_ZOOM = 1.45;
const SETTLING_PICTURES = 6;
const SHADOW_BALLS = { pelvis: 0.2, chest: 0.22, head: 0.14, kneeL: 0.1, kneeR: 0.1, ankleL: 0.085, ankleR: 0.085 } as const satisfies Partial<Record<keyof BodyPose, number>>;

interface Standing {
  readonly feet: Vec3;
  readonly walked: readonly [number, number];
}

export interface WhiteRoom {
  readonly simulation: Simulation;
  readonly welcome: (being: FigureShape) => void;
  readonly isWhole: () => boolean;
  readonly step: (seconds: number) => void;
  readonly follow: (feet: Vec3) => void;
  readonly open: (passage: Passage) => void;
  readonly pictureShown: () => void;
  readonly secondsOpen: () => number;
  readonly isGone: () => boolean;
  readonly shot: (camera: CameraPose, body: BodyPose, aspect: number, blend: number) => RoomShot;
}

export function createWhiteRoom(pass: WhiteRoomPass, facing: Vec3): WhiteRoom {
  const simulation = createSimulation(FLOOR, FIRST_HOME, facing);
  let ahead = simulation.walker().forward;
  let now: Standing = { feet: simulation.walker().position, walked: [0, 0] };
  let before = now;
  let seconds = 0;
  let sinceArrival = -1;
  let opening = -1;
  let settling = 0;
  let openedAt: readonly [number, number] | undefined;
  let being: FigureShape | undefined;

  return {
    simulation,
    welcome: (shape) => {
      being = shape;
      pass.welcome(shape);
    },
    isWhole: () => sinceArrival >= FIGURE_GLITCH.within,
    step: (passed) => {
      seconds += passed;
      if (sinceArrival >= 0) sinceArrival += passed;
      else if (pass.canShowBeing()) sinceArrival = 0;
      if (opening >= 0 && settling >= SETTLING_PICTURES) opening += passed;
    },
    follow: (feet) => {
      const up = normalize(feet);
      ahead = normalize(tangentPart(ahead, up));
      const moved = sub(feet, now.feet);
      before = now;
      now = { feet, walked: [now.walked[0] + dot(moved, cross(ahead, up)), now.walked[1] + dot(moved, ahead)] };
    },
    open: (passage) => {
      const carried = (standing: Standing): Standing => ({ ...standing, feet: passage.point(standing.feet) });
      ahead = passage.direction(ahead);
      [before, now] = [carried(before), carried(now)];
      openedAt = now.walked;
      opening = 0;
    },
    pictureShown: () => {
      settling += 1;
    },
    secondsOpen: () => opening,
    isGone: () => isWholeRoomOpen(opening),
    shot: (camera, body, aspect, blend) => {
      const feet = mix(before.feet, now.feet, blend);
      const walked = [before.walked[0] + (now.walked[0] - before.walked[0]) * blend, before.walked[1] + (now.walked[1] - before.walked[1]) * blend] as const;
      const up = normalize(feet);
      const right = cross(ahead, up);
      const inRoom = (point: Vec3): Vec3 => {
        const away = sub(point, feet);
        return [dot(away, right), dot(away, up), dot(away, ahead)];
      };
      const presence = opening < 0 ? presenceAt(sinceArrival) : 1;
      const shadows = Object.entries(SHADOW_BALLS).map(([joint, radius]): RoomShadow => ({ at: inRoom(body[joint as keyof typeof SHADOW_BALLS]), radius: radius * presence }));
      if (opening < 0) being?.pose(boneDualQuaternions(body, simulation.headTurn(), simulation.chestSwell(), simulation.hands()));
      const { viewProjection, inverseViewProjection } = lensOf(camera, aspect);
      return { viewProjection, inverseViewProjection, camera: camera.eye, feet, right, up, ahead, walked, openedAt: openedAt ?? walked, shadows, seconds, being: { presence, tear: opening < 0 ? tearAt(sinceArrival) : 0, beat: beatAt(sinceArrival) }, opening, pulse: opening < 0 ? 1 : 0 };
    },
  };
}

export interface Pose {
  readonly at: Vec3;
  readonly facing: Vec3;
}

export function passageBetween(from: Pose, to: Pose): Passage {
  const axes = ({ at, facing }: Pose): readonly [Vec3, Vec3, Vec3] => {
    const up = normalize(at);
    const forward = normalize(tangentPart(facing, up));
    return [cross(forward, up), up, forward];
  };
  const [entry, exit] = [axes(from), axes(to)];
  const direction = (world: Vec3): Vec3 => exit.reduce<Vec3>((sum, axis, index) => add(sum, scale(axis, dot(world, entry[index]!))), [0, 0, 0]);
  return { direction, point: (world) => add(to.at, direction(sub(world, from.at))) };
}
