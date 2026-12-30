/** @central The boats that somebody rows, or that lie moored or adrift, as bodies of the one rigid world. Water, wind and oars move such a boat by the laws of rowboat.ts; everything else that is solid moves it here. Before each step its body is put where the boat is, with the speed the boat has and the water holding it up, and after the step whatever a blow or a push has changed goes back into the boat: its way, its turn, how it rocks and how deep it is pressed. So a falling boat knocks a moored one aside, and two boats shove each other off. AFLOAT says how near to the being this is done and how far a blow may rock a hull. */
import { add, distanceBetween, dot, length, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { type BodyId, NO_LAND, type RigidMotion } from './rigid/index.ts';
import { MATTERS, type RigidBodies } from './rigid-bodies.ts';
import { type BoatState, HULL, hullPlaced, portOf } from './rowboat.ts';
import { HULL_SHAPE } from './tumbling-boat.ts';

export const AFLOAT = { within: 25, feltFrom: 0.01, rocks: 0.9, bounces: 1.2 } as const;

export interface Floater {
  readonly boat: BoatState;
  readonly aboardKilograms: number;
  readonly gravity: number;
}

export interface Afloat {
  readonly put: (rigid: RigidBodies, floaters: readonly (Floater | null)[], here: Vec3) => void;
  readonly pushed: (rigid: RigidBodies, index: number, boat: BoatState) => BoatState | null;
  readonly holds: (index: number) => boolean;
}

interface Put {
  readonly body: BodyId;
  readonly kilograms: number;
  given: RigidMotion;
}

const atMost = (value: number, most: number): number => Math.max(-most, Math.min(most, value));

export function motionOfBoat(boat: BoatState): RigidMotion {
  const { up, bow, velocity, yawRate, heave, pitch, roll, sinking, aloft } = boat;
  const spin = add(scale(up, yawRate), add(scale(portOf(boat), -pitch.speed), scale(bow, roll.speed)));
  return { ...hullPlaced(boat), velocity: add(velocity, scale(up, heave.speed - sinking + (aloft?.climb ?? 0))), spin };
}

export function shoved(boat: BoatState, velocity: Vec3, spin: Vec3): BoatState {
  const { up, bow, heave, pitch, roll } = boat;
  const { rocks, bounces } = AFLOAT;
  return {
    ...boat,
    velocity: add(boat.velocity, tangentPart(velocity, up)),
    yawRate: boat.yawRate + dot(spin, up),
    heave: { ...heave, speed: atMost(heave.speed + dot(velocity, up), bounces) },
    pitch: { ...pitch, speed: atMost(pitch.speed - dot(spin, portOf(boat)), rocks) },
    roll: { ...roll, speed: atMost(roll.speed + dot(spin, bow), rocks) },
  };
}

export function createAfloat(): Afloat {
  const bodies = new Map<number, Put>();
  const putDown = (rigid: RigidBodies, index: number, motion: RigidMotion, kilograms: number): Put => {
    const known = bodies.get(index);
    if (known?.kilograms === kilograms) {
      rigid.place(known.body, motion);
      return known;
    }
    if (known) rigid.remove(known.body);
    const put: Put = { body: rigid.add({ ...motion, motion: 'dynamic', layer: 'afloat', matter: MATTERS.hull, parts: HULL_SHAPE, kilograms, land: NO_LAND }), kilograms, given: motion };
    bodies.set(index, put);
    return put;
  };
  return {
    put: (rigid, floaters, here) => floaters.forEach((floater, index) => {
      const isNear = floater !== null && distanceBetween(scale(floater.boat.up, floater.boat.radius), here) < AFLOAT.within;
      if (!isNear) {
        const gone = bodies.get(index);
        if (gone) rigid.remove(gone.body);
        bodies.delete(index);
        return;
      }
      const { boat, aboardKilograms, gravity } = floater;
      const put = putDown(rigid, index, motionOfBoat(boat), HULL.mass + aboardKilograms);
      put.given = rigid.motion(put.body);
      rigid.push(put.body, scale(boat.up, put.kilograms * gravity));
    }),
    pushed: (rigid, index, boat) => {
      const put = bodies.get(index);
      if (!put || rigid.touching(put.body).length === 0) return null;
      const { velocity, spin } = rigid.motion(put.body);
      const [quicker, turns] = [sub(velocity, put.given.velocity), sub(spin, put.given.spin)];
      return length(quicker) + length(turns) < AFLOAT.feltFrom ? null : shoved(boat, quicker, turns);
    },
    holds: (index) => bodies.has(index),
  };
}
