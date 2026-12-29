/** @central Finds where somebody can stand to look at something, in any room of any world. A wish says where one would best stand and what is to be seen; the room says only where its floor is, what is dry and what can be seen from where. The nearest spot to the wish is taken where a body fits with the camera behind it and the view ahead is open; without one the spot of the wish itself is kept. A floor far above or below the wish is another storey and does not count. It knows no place by name, and up is away from the origin. */
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';

export const STANDING_VIEW = {
  overFloor: 0.3,
  body: { knee: 0.6, head: 1.9, aside: 0.7 },
  camera: { back: 3.2, up: 2.1 },
  ahead: 7,
  strays: 5,
  rings: [1.5, 3, 5, 7.5, 10.5],
  bearings: 12,
  looks: [-0.25, 0.25],
} as const;

export interface ViewWish {
  readonly stands: Vec3;
  readonly looks: Vec3;
}

export interface Room {
  readonly floorUnder: (at: Vec3) => Vec3;
  readonly isDry: (at: Vec3) => boolean;
  readonly isClear: (from: Vec3, to: Vec3) => boolean;
}

export interface StandingView {
  readonly at: Vec3;
  readonly toward: Vec3;
  readonly pitch: number;
}

const V = STANDING_VIEW;

function spotsRound(at: Vec3): readonly Vec3[] {
  const up = normalize(at);
  const ahead = normalize(tangentPart(Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], up));
  const aside = cross(up, ahead);
  return [at, ...V.rings.flatMap((metres) => Array.from({ length: V.bearings }, (_, index) => {
    const turn = (2 * Math.PI * index) / V.bearings;
    return add(at, add(scale(ahead, metres * Math.cos(turn)), scale(aside, metres * Math.sin(turn))));
  }))];
}

function viewFrom(at: Vec3, looks: Vec3): StandingView {
  const up = normalize(at);
  const away = sub(looks, add(at, scale(up, V.body.head)));
  const level = tangentPart(away, up);
  const [lowest, highest] = V.looks;
  return { at, toward: normalize(level), pitch: Math.max(lowest, Math.min(highest, Math.atan2(dot(away, up), length(level)))) };
}

function hasRoom({ at, toward }: StandingView, { isDry, isClear }: Room): boolean {
  const up = normalize(at);
  const aside = scale(cross(up, toward), V.body.aside);
  const [knee, head] = [V.body.knee, V.body.head].map((metres) => add(at, scale(up, metres))) as [Vec3, Vec3];
  const lens = add(at, add(scale(up, V.camera.up), scale(toward, -V.camera.back)));
  return isDry(at) && isClear(knee, head) && isClear(sub(knee, aside), add(knee, aside)) && isClear(sub(head, aside), add(head, aside)) && isClear(head, lens) && isClear(head, add(head, scale(toward, V.ahead)));
}

export function standingView({ stands, looks }: ViewWish, room: Room): StandingView {
  const viewAt = (spot: Vec3): StandingView => {
    const floor = room.floorUnder(spot);
    return viewFrom(add(floor, scale(normalize(floor), V.overFloor)), looks);
  };
  const wished = viewAt(stands);
  const isNearLevel = ({ at }: StandingView): boolean => Math.abs(length(at) - length(stands)) < V.strays;
  for (const spot of spotsRound(stands)) {
    const view = viewAt(spot);
    if (isNearLevel(view) && hasRoom(view, room)) return view;
  }
  return isNearLevel(wished) ? wished : viewFrom(stands, looks);
}
