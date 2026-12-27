/** @central The white room as a place to be: the being's own simulation on an endless white floor, and the picture of the room that follows it. It runs from the first moment, long before there is a planet, on the far side of the planet from everything the world shows first. The floor follows the being like ground until something else has to stand on it; from then on it is one level plane. */
import type { BodyPose } from '../engine/body/index.ts';
import { cross, dot, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { createSimulation, type Ground, type Simulation } from '../engine/physics/index.ts';
import type { FigureShape, RoomShadow, RoomShot, WhiteRoomPass } from '../engine/gpu/index.ts';
import { PLANET, type Plane, type Sight } from '../engine/world/index.ts';
import type { Entrance } from './entrance.ts';
import type { CameraPose } from './follow-camera.ts';
import type { WornBody } from './worn-body.ts';
import { lensOf } from './portal-views.ts';

export const OPEN_SIGHT: Sight = { clearShare: () => 1, clear: () => true };
export const ROOM_ZOOM = 1.45;
const SHADOW_BALLS = { pelvis: 0.2, chest: 0.22, head: 0.14, kneeL: 0.1, kneeR: 0.1, ankleL: 0.085, ankleR: 0.085 } as const satisfies Partial<Record<keyof BodyPose, number>>;

interface Standing {
  readonly feet: Vec3;
  readonly walked: readonly [number, number];
}

export interface WhiteRoom {
  readonly simulation: Simulation;
  readonly body: () => BodyPose;
  readonly welcome: (being: FigureShape) => void;
  readonly isInhabited: () => boolean;
  readonly step: (seconds: number) => void;
  readonly follow: (feet: Vec3) => void;
  readonly levelFloor: () => void;
  readonly floor: () => Plane;
  readonly shot: (camera: CameraPose, body: BodyPose, aspect: number, blend: number, others?: readonly RoomShadow[]) => RoomShot;
  readonly pose: (body: BodyPose) => void;
}

export function createWhiteRoom(pass: WhiteRoomPass, { start, setsOut }: Pick<Entrance, 'start' | 'setsOut'>, worn: Pick<WornBody, 'fitted' | 'bones'>): WhiteRoom {
  let levelAbout: Vec3 | null = null;
  const ground: Ground = { sea: 0, under: (direction) => ({ radius: levelAbout ? PLANET.radius / dot(normalize(direction), levelAbout) : PLANET.radius }) };
  const onFloor = (position: Vec3): Vec3 => scale(normalize(position), ground.under(position).radius);
  const simulation = createSimulation(ground, normalize(start), setsOut);
  const upAt = (feet: Vec3): Vec3 => levelAbout ?? normalize(feet);
  let ahead = simulation.walker().forward;
  let now: Standing = { feet: onFloor(simulation.walker().position), walked: [0, 0] };
  let before = now;
  let seconds = 0;
  let being: FigureShape | undefined;

  return {
    simulation,
    body: () => worn.fitted(simulation),
    welcome: (shape) => {
      being = shape;
      pass.welcome(shape);
    },
    isInhabited: pass.canShowBeing,
    step: (passed) => {
      seconds += passed;
      if (!levelAbout) simulation.lullMonster();
    },
    follow: (position) => {
      const feet = onFloor(position);
      const up = upAt(feet);
      ahead = normalize(tangentPart(ahead, up));
      const moved = sub(feet, now.feet);
      before = now;
      now = { feet, walked: [now.walked[0] + dot(moved, cross(ahead, up)), now.walked[1] + dot(moved, ahead)] };
    },
    levelFloor: () => {
      levelAbout = normalize(now.feet);
    },
    floor: () => [...upAt(now.feet), PLANET.radius],
    pose: (body) => being?.pose(worn.bones(body, simulation, simulation.hands())),
    shot: (camera, body, aspect, blend, others = []) => {
      const feet = mix(before.feet, now.feet, blend);
      const walked = [before.walked[0] + (now.walked[0] - before.walked[0]) * blend, before.walked[1] + (now.walked[1] - before.walked[1]) * blend] as const;
      const up = upAt(feet);
      const right = cross(ahead, up);
      const inRoom = (point: Vec3): Vec3 => {
        const away = sub(point, feet);
        return [dot(away, right), dot(away, up), dot(away, ahead)];
      };
      const own = Object.entries(SHADOW_BALLS).map(([joint, radius]): RoomShadow => ({ at: body[joint as keyof typeof SHADOW_BALLS], radius }));
      const { viewProjection, inverseViewProjection } = lensOf(camera, aspect);
      return { viewProjection, inverseViewProjection, camera: camera.eye, feet, right, up, ahead, walked, shadows: [...own, ...others].map(({ at, radius }) => ({ at: inRoom(at), radius })), seconds };
    },
  };
}
