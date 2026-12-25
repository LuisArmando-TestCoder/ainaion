/** @central How the Wendigo leads the being out of the white rooms. In the farthest hall somebody small waits. When the being has it in view, the Wendigo rises on the open floor between them, a step aside, opens its door on the line the being walks and goes through first. The door leads to the court before the tree in the great temple, and stays open until the being has followed. HALL_MEETING holds every number; main.ts says who waits and where the door leads. */
import type { DoorSpot, Guest, Monster } from '../engine/life/index.ts';
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../engine/math/index.ts';

export const HALL_MEETING = {
  seenWithin: 19,
  notWithin: 14,
  aheadOfEyes: 0.82,
  risesBeforeOther: 10,
  risesAside: 1.5,
  opensBeforeOther: 5,
  befriendsAt: 0.9,
} as const;

export interface HallScene {
  readonly being: Vec3;
  readonly eye: Vec3;
  readonly toward: Vec3;
  readonly isInHalls: boolean;
  readonly waiting: Vec3 | null;
  readonly host: Pick<Monster, 'errand' | 'door'>;
}

export interface HallDeeds {
  readonly gate: DoorSpot | null;
  readonly isClear: (from: Vec3, to: Vec3) => boolean;
  readonly raiseHost: (at: Vec3, guest: () => Guest | undefined) => void;
  readonly befriend: () => void;
}

export interface HallMeeting {
  readonly step: (scene: HallScene) => void;
  readonly isOn: () => boolean;
}

export interface HallMarks {
  readonly rises: Vec3;
  readonly opens: Vec3;
}

export function marksBetween({ being, eye, toward, isInHalls, waiting }: HallScene): HallMarks | null {
  if (!isInHalls || !waiting) return null;
  const metres = distanceBetween(being, waiting);
  if (metres > HALL_MEETING.seenWithin || metres < HALL_MEETING.notWithin) return null;
  if (dot(normalize(sub(waiting, eye)), normalize(toward)) < HALL_MEETING.aheadOfEyes) return null;
  const back = normalize(sub(being, waiting));
  const aside = cross(normalize(being), back);
  return {
    rises: add(waiting, add(scale(back, HALL_MEETING.risesBeforeOther), scale(aside, HALL_MEETING.risesAside))),
    opens: add(waiting, scale(back, HALL_MEETING.opensBeforeOther)),
  };
}

export function createHallMeeting({ gate, isClear, raiseHost, befriend }: HallDeeds): HallMeeting {
  let leadsBy: Vec3 | undefined;
  let isThrough = false;
  const guest = (): Guest | undefined => (leadsBy && { gate, isThrough, leadsBy });
  const begin = (scene: HallScene): void => {
    const marks = marksBetween(scene);
    if (!marks || !scene.waiting || scene.host.door || !isClear(scene.eye, scene.waiting)) return;
    leadsBy = marks.opens;
    isThrough = false;
    raiseHost(marks.rises, guest);
  };
  return {
    step: (scene) => {
      if (!gate) return;
      if (!leadsBy) return begin(scene);
      isThrough ||= !scene.isInHalls;
      const { door, errand } = scene.host;
      if (door && door.openness >= HALL_MEETING.befriendsAt && !isThrough) befriend();
      if (errand === 'roam') leadsBy = undefined;
    },
    isOn: () => leadsBy !== undefined,
  };
}
