/** @central How the Wendigo leads the being out of the white rooms. In the farthest hall the book floats. When the being has it in view, the Wendigo rises on the open floor between them, a step aside, opens its door on the line the being walks and goes through first. As the door opens the book comes to the being's hand, so nobody leaves without it. The door leads to the court before the tree in the great temple, and stays open until the being has followed. HALL_MEETING holds every number; main.ts says where the book floats and where the door leads. */
import type { DoorSpot, Guest, Monster } from '../engine/life/index.ts';
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../engine/math/index.ts';

export const HALL_MEETING = {
  seenWithin: 19,
  notWithin: 14,
  aheadOfEyes: 0.82,
  risesBeforeBook: 10,
  risesAside: 1.5,
  opensBeforeBook: 5,
  givesAt: 0.5,
} as const;

export interface HallScene {
  readonly being: Vec3;
  readonly eye: Vec3;
  readonly toward: Vec3;
  readonly isInHalls: boolean;
  readonly book: Vec3 | null;
  readonly host: Pick<Monster, 'errand' | 'door'>;
}

export interface HallDeeds {
  readonly gate: DoorSpot | null;
  readonly isClear: (from: Vec3, to: Vec3) => boolean;
  readonly raiseHost: (at: Vec3, guest: () => Guest | undefined) => void;
  readonly giveBook: () => void;
}

export interface HallMeeting {
  readonly step: (scene: HallScene) => void;
  readonly isOn: () => boolean;
}

export interface HallMarks {
  readonly rises: Vec3;
  readonly opens: Vec3;
}

export function marksBetween({ being, eye, toward, isInHalls, book }: HallScene): HallMarks | null {
  if (!isInHalls || !book) return null;
  const metres = distanceBetween(being, book);
  if (metres > HALL_MEETING.seenWithin || metres < HALL_MEETING.notWithin) return null;
  if (dot(normalize(sub(book, eye)), normalize(toward)) < HALL_MEETING.aheadOfEyes) return null;
  const back = normalize(sub(being, book));
  const aside = cross(normalize(being), back);
  return {
    rises: add(book, add(scale(back, HALL_MEETING.risesBeforeBook), scale(aside, HALL_MEETING.risesAside))),
    opens: add(book, scale(back, HALL_MEETING.opensBeforeBook)),
  };
}

export function createHallMeeting({ gate, isClear, raiseHost, giveBook }: HallDeeds): HallMeeting {
  let leadsBy: Vec3 | undefined;
  let isThrough = false;
  const guest = (): Guest | undefined => (leadsBy && { gate, isThrough, leadsBy });
  const begin = (scene: HallScene): void => {
    const marks = marksBetween(scene);
    if (!marks || !scene.book || scene.host.door || !isClear(scene.eye, scene.book)) return;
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
      if (door && door.openness >= HALL_MEETING.givesAt && !isThrough) giveBook();
      if (errand === 'roam') leadsBy = undefined;
    },
    isOn: () => leadsBy !== undefined,
  };
}
