/** @central How a bone turns about its own length, seen in which way the next one bends. A hinge measured against the chest has no direction once the arm points sideways, so the elbow's hinge goes with the upper arm: `easyBend` is where the elbow bends in an arm that is simply carried there from the side, `turnSeen` how far the upper arm is turned from that, and UPPER_ARM_TURNS how far it can be, which grows outward as the arm goes ahead or up and inward as it goes behind. Whatever bends past that range bends backwards: `bentWithin` lays it on the nearest end of the range, and a bend toward the far side shrinks to a straight arm on the way, so that nothing leaps from one end to the other. In an arm folded flat upon itself the turn hardly shows, so there it is let be. `aimOf` says where an elbow points when the arm reaches somewhere, and `keeps` how much of its turn it takes along: none of it is an arm at ease. */
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, dot, length, normalize, rotateAround, scale, type Vec3 } from '../math/vec3.ts';
import { sideSign, type Side } from './anatomy.ts';
import { carriedAlong, orthogonalTo, type Frame } from './frames.ts';

interface TurnRoom {
  readonly spread: number;
  readonly ahead: number;
  readonly behind: number;
  readonly raised: number;
}

export interface TurnRooms {
  readonly outward: TurnRoom;
  readonly inward: TurnRoom;
}

export interface Bones {
  readonly upper: Vec3;
  readonly lower: Vec3;
}

export const UPPER_ARM_TURNS: TurnRooms = {
  outward: { spread: 100, ahead: 45, behind: 0, raised: 80 },
  inward: { spread: 95, ahead: 0, behind: 60, raised: -50 },
};

const KNOWN_FROM = 0.2;
const SHOWS_FROM_FOLDED = 0.6;
const DEGREE = Math.PI / 180;
const FULL_TURN = 360;
const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));

const easyBend = ({ right, forward }: Frame, side: Side, upper: Vec3): Vec3 => normalize(orthogonalTo(carriedAlong(scale(right, sideSign(side)), upper, forward), upper));

const turnedBend = (easy: Vec3, upper: Vec3, side: Side, turn: number): Vec3 => rotateAround(easy, upper, sideSign(side) * turn * DEGREE);

const roomOf = ({ spread, ahead, behind, raised }: TurnRoom, { up, forward }: Frame, upper: Vec3): number =>
  spread + ahead * Math.max(0, dot(upper, forward)) + behind * Math.max(0, -dot(upper, forward)) + raised * Math.max(0, dot(upper, up));

export interface Turn {
  readonly kept: number;
  readonly beyond: number;
}

export function turnSeen(frame: Frame, { upper, lower }: Bones, side: Side, { outward, inward }: TurnRooms): Turn {
  const [least, most] = [-roomOf(outward, frame, upper), roomOf(inward, frame, upper)];
  const middle = (least + most) / 2;
  const easy = easyBend(frame, side, upper);
  const turned = (sideSign(side) * Math.atan2(dot(upper, cross(easy, lower)), dot(easy, lower))) / DEGREE;
  const nearest = turned - FULL_TURN * Math.round((turned - middle) / FULL_TURN);
  const beyond = (nearest - clamp(nearest, least, most)) * smoothstep(0, SHOWS_FROM_FOLDED, length(cross(upper, lower)) + Math.max(0, dot(upper, lower)));
  return { kept: nearest - beyond, beyond };
}

export function bentWithin(frame: Frame, bones: Bones, side: Side, rooms: TurnRooms): Vec3 {
  const { upper, lower } = bones;
  const { kept, beyond } = turnSeen(frame, bones, side, rooms);
  const bend = Math.atan2(length(cross(upper, lower)), dot(upper, lower)) * Math.cos(beyond * DEGREE);
  return add(scale(upper, Math.cos(bend)), scale(turnedBend(easyBend(frame, side, upper), upper, side, kept), Math.sin(bend)));
}

export function aimOf(frame: Frame, bones: Bones, side: Side, rooms: TurnRooms, toward: Vec3, keeps: number): Vec3 {
  const known = smoothstep(0, KNOWN_FROM, length(cross(bones.upper, bones.lower)));
  const along = normalize(toward);
  return scale(turnedBend(easyBend(frame, side, along), along, side, turnSeen(frame, bones, side, rooms).kept * known * keeps), -1);
}
