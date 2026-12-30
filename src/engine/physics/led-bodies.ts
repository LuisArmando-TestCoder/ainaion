/** @central Solid things whose way is known before they go it: a piece of a ship on its fall to a chosen place, a trunk that stands, the leg of a giant, the being itself. Each is one body of the shared world that is led along that way, so it pushes and holds up whatever is loose and nothing moves it. Whoever knows such things names them each step under a key of their own; a thing that is no longer named is gone, and one that is named again comes back where it is. A thing with a `turn` is led as it is turned, and a rod only says which way it points `along`, so it never spins about itself. */
import { type Quaternion, rotateByQuaternion } from '../math/dual-quaternion.ts';
import { joined, NO_TURN, turnBetween } from '../math/quaternion.ts';
import { distanceBetween, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { type BodyId, type BodyPlan, capsule, type Part } from './rigid/index.ts';
import { type Being, type Company, createRigidBodies, type RigidBodies, type RigidLayer } from './rigid-bodies.ts';

export const LED_BODIES = { leaps: 8 } as const;

export interface LedThing extends Pick<BodyPlan<RigidLayer>, 'layer' | 'matter' | 'parts'> {
  readonly key: unknown;
  readonly at: Vec3;
  readonly turn?: Quaternion;
  readonly along?: Vec3;
}

export interface Rod {
  readonly from: Vec3;
  readonly toward: Vec3;
  readonly metres: number;
  readonly radius: number;
}

const ROD: Vec3 = [0, 1, 0];

export const rodAlong = ({ from, toward, metres, radius }: Rod): { readonly at: Vec3; readonly along: Vec3; readonly parts: readonly Part[] } => ({ at: from, along: normalize(sub(toward, from)), parts: [capsule([0, 0, 0], scale(ROD, metres), radius)] });

function turnOf({ turn, along }: LedThing, before: Quaternion): Quaternion {
  if (turn || !along) return turn ?? NO_TURN;
  return joined(turnBetween(rotateByQuaternion(before, ROD), along), before);
}

export interface LedBodies {
  readonly lead: (rigid: RigidBodies, things: readonly LedThing[], seconds: number) => void;
  readonly count: () => number;
}

export function createLedBodies(): LedBodies {
  const bodies = new Map<unknown, BodyId>();
  return {
    lead: (rigid, things, seconds) => {
      const named = new Set(things.map(({ key }) => key));
      [...bodies].filter(([key]) => !named.has(key)).forEach(([key, body]) => {
        rigid.remove(body);
        bodies.delete(key);
      });
      things.forEach((thing) => {
        const { key, at, layer, matter, parts } = thing;
        const body = bodies.get(key);
        const turn = turnOf(thing, body === undefined ? NO_TURN : rigid.motion(body).turn);
        if (body === undefined) bodies.set(key, rigid.add({ motion: 'kinematic', layer, matter, parts, kilograms: 1, at, turn }));
        else if (distanceBetween(rigid.motion(body).at, at) > LED_BODIES.leaps) rigid.place(body, { at, turn });
        else rigid.lead(body, { at, turn }, seconds);
      });
    },
    count: () => bodies.size,
  };
}

export function ledCompany(thingsNear: (being: Being) => readonly LedThing[]): Company {
  const bodies = createLedBodies();
  let rigid = createRigidBodies();
  return {
    enter: (shared) => (rigid = shared),
    act: (being, seconds) => bodies.lead(rigid, thingsNear(being), seconds),
    follow: () => undefined,
    heavies: () => [],
  };
}
