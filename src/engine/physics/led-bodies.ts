/** @central Solid things whose way is known before they go it: a piece of a ship on its fall to a chosen place, a trunk that stands. Each is one body of the shared world that is led along that way, so it pushes and holds up whatever is loose and nothing moves it. Whoever knows such things names them each step under a key of their own; a thing that is no longer named is gone, and one that is named again comes back where it is. */
import { distanceBetween } from '../math/vec3.ts';
import type { BodyId, BodyPlan, RigidPose } from './rigid/index.ts';
import { type Being, type Company, createRigidBodies, type RigidBodies, type RigidLayer } from './rigid-bodies.ts';

export const LED_BODIES = { leaps: 8 } as const;

export interface LedThing extends RigidPose, Pick<BodyPlan<RigidLayer>, 'layer' | 'matter' | 'parts'> {
  readonly key: unknown;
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
      things.forEach(({ key, at, turn, layer, matter, parts }) => {
        const body = bodies.get(key);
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
