/** @central Moves the bodies that are awake through one step. The step is cut into short parts. In each the pull and the air change the speeds, the joints and contacts mend them, the bodies go on, and then everything is solved once more without mending, so that no push meant to correct a place stays behind as speed. The bounce comes last. */
import { add, length, scale, type Vec3 } from '../../math/vec3.ts';
import { type Body, goOn, tumbled } from './body.ts';
import { aimContact, beginContact, bounceBack, type Contact, followContact, solveContact } from './contact.ts';
import { aimJoint, type Joint, solveJoint } from './joint.ts';
import type { RigidMeasures } from './measures.ts';
import { FLOATS_PER_BODY, softness } from './row.ts';
import { applied } from './tensor.ts';

export interface Stepping {
  readonly moving: ReadonlySet<Body>;
  readonly contacts: readonly Contact[];
  readonly joints: readonly Joint[];
}

function noMoreThan(vector: Vec3, most: number): Vec3 {
  const size = length(vector);
  return size > most ? scale(vector, most / size) : vector;
}

function quicken(body: Body, pull: Vec3, seconds: number): void {
  const { through, turning, touching } = body.drag;
  const rubs = body.isTouching ? touching : 0;
  const pulled = add(body.velocity, scale(add(pull, scale(body.force, body.lightness)), seconds));
  const twisted = add(tumbled(body, seconds), scale(applied(body.ease, body.twist), seconds));
  body.velocity = scale(pulled, Math.exp(-(through + rubs) * seconds));
  body.spin = scale(twisted, Math.exp(-(turning + rubs) * seconds));
}

function givenSlots({ moving, contacts, joints }: Stepping): readonly Body[] {
  const present = new Set(moving);
  contacts.forEach(({ one, other }) => {
    if (one) present.add(one);
    present.add(other);
  });
  joints.forEach(({ one, other }) => present.add(one.body).add(other.body));
  return [...present].map((body, index) => Object.assign(body, { slot: index + 1 }));
}

export const secondsPerPart = (seconds: number, { parts }: Pick<RigidMeasures, 'parts'>): number => seconds / parts;

export function solveStep(stepping: Stepping, pullAt: (at: Vec3) => Vec3, measures: RigidMeasures, seconds: number): void {
  const { moving, contacts, joints } = stepping;
  const present = givenSlots(stepping);
  const speeds = new Float64Array((present.length + 1) * FLOATS_PER_BODY);
  const load = ({ slot, velocity, spin }: Body): void => {
    speeds.set(velocity, slot * FLOATS_PER_BODY);
    speeds.set(spin, slot * FLOATS_PER_BODY + 3);
  };
  const unload = (body: Body): void => {
    const [x, y, z, a, b, c] = speeds.subarray(body.slot * FLOATS_PER_BODY, (body.slot + 1) * FLOATS_PER_BODY) as unknown as readonly [number, number, number, number, number, number];
    body.velocity = noMoreThan([x, y, z], measures.fastest);
    body.spin = noMoreThan([a, b, c], measures.fastestSpin);
  };
  const solve = (isMending: boolean): void => {
    joints.forEach((joint) => solveJoint(joint, speeds, isMending));
    contacts.forEach((contact) => solveContact(contact, speeds, isMending));
  };
  const h = secondsPerPart(seconds, measures);
  const contactSoft = softness(measures.contacts.hertz, measures.contacts.damping, h);
  const jointSoft = softness(measures.joints.hertz, measures.joints.damping, h);
  const free = [...moving].filter(({ motion }) => motion === 'dynamic');
  const pulls = free.map(({ at }) => pullAt(at));
  present.forEach(load);
  contacts.forEach(aimContact);
  for (let part = 0; part < measures.parts; part++) {
    free.forEach((body, index) => {
      quicken(body, pulls[index]!, h);
      load(body);
    });
    joints.forEach((joint) => aimJoint(joint, jointSoft, h, speeds));
    contacts.forEach((contact) => beginContact(contact, contactSoft, measures.sinks, measures.contacts.quickest, h, speeds));
    solve(true);
    free.forEach(unload);
    contacts.forEach((contact) => followContact(contact, speeds, h));
    moving.forEach((body) => goOn(body, h));
    solve(false);
    free.forEach(unload);
  }
  contacts.forEach((contact) => bounceBack(contact, measures.bouncesFrom, speeds));
  free.forEach(unload);
}
