/** @central The rigid bodies of a world, simulated together. It is built after JoltPhysics by Jorrit Rouwe: bodies that are static, kinematic or dynamic, layers that say who meets whom, joints with limits and motors, islands that fall asleep as one, and word of every impact. What is different is the ground, which is asked and never copied, the pull, which points wherever a planet lies, and that everything can be put back as it was. It knows no planet, no boat and no being: whoever uses it hands it plans and reads back where things are. */
import { rotateByQuaternion } from '../../math/dual-quaternion.ts';
import { joined, turnedApart, turnToBasis } from '../../math/quaternion.ts';
import type { Restore } from '../../math/restore.ts';
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Body, type BodyId, type BodyPlan, createBody, kick, motionOf, type RigidMotion, type RigidPose, setMotion, speedAt, stateOf } from './body.ts';
import { type Contact, type Impact, impactOf } from './contact.ts';
import { findContacts, wake } from './finding.ts';
import { islandsOf } from './island.ts';
import { allRows, anglesOf, createJoint, type Drive, type Joint, type JointAngles, type JointPlan, pulledWith } from './joint.ts';
import { type Land, NO_LAND } from './land.ts';
import { RIGID, type RigidMeasures } from './measures.ts';
import { secondsPerPart, solveStep } from './solving.ts';
import { applied } from './tensor.ts';

export type JointId = number;

export interface RigidSetting<Layer extends string> {
  readonly pullAt: (at: Vec3) => Vec3;
  readonly meets: (one: Layer, other: Layer) => boolean;
  readonly land?: Land;
  readonly measures?: RigidMeasures;
}

export interface Carriage {
  readonly point: (point: Vec3) => Vec3;
  readonly direction: (direction: Vec3) => Vec3;
}

export interface RigidStep {
  readonly impacts: readonly Impact[];
  readonly broken: readonly JointId[];
}

export interface RigidWorld<Layer extends string = string> {
  readonly add: (plan: BodyPlan<Layer>) => BodyId;
  readonly remove: (id: BodyId) => void;
  readonly join: (plan: JointPlan) => JointId;
  readonly unjoin: (id: JointId) => void;
  readonly drive: (id: JointId, drive: Drive | undefined) => void;
  readonly angles: (id: JointId) => JointAngles;
  readonly motion: (id: BodyId) => RigidMotion;
  readonly place: (id: BodyId, motion: Partial<RigidMotion>) => void;
  readonly lead: (id: BodyId, toward: RigidPose, seconds: number) => void;
  readonly push: (id: BodyId, force: Vec3, at?: Vec3) => void;
  readonly strike: (id: BodyId, impulse: Vec3, at?: Vec3) => void;
  readonly quicken: (id: BodyId, at: Vec3, toward: Vec3, speed: number) => boolean;
  readonly isAsleep: (id: BodyId) => boolean;
  readonly isTouching: (id: BodyId) => boolean;
  readonly touching: (id: BodyId) => readonly BodyId[];
  readonly awakeFor: (id: BodyId) => number;
  readonly awake: () => number;
  readonly step: (seconds: number) => RigidStep;
  readonly carry: (ids: readonly BodyId[], carriage: Carriage) => void;
  readonly keep: () => Restore;
}

const NOWHERE: Vec3 = [0, 0, 0];

function fallAsleep(moving: ReadonlySet<Body>, contacts: readonly Contact[], joints: readonly Joint[], still: RigidMeasures['still'], seconds: number): void {
  const isStill = ({ velocity, spin, reach }: Body): boolean => length(velocity) + length(spin) * reach < still.speed;
  const touching = contacts.flatMap(({ one, other }) => (one ? [[one, other] as const] : []));
  const joinedUp = joints.map(({ one, other }) => [one.body, other.body] as const);
  for (const island of islandsOf([...moving].filter(({ motion }) => motion === 'dynamic'), [...touching, ...joinedUp])) {
    island.forEach((body) => {
      body.stillFor = isStill(body) ? body.stillFor + seconds : 0;
      body.awakeFor += seconds;
    });
    if (island.every(({ stillFor }) => stillFor >= still.seconds)) island.forEach((body) => Object.assign(body, { isAsleep: true, velocity: NOWHERE, spin: NOWHERE }));
  }
}

function heard(contacts: readonly Contact[], touchedBefore: ReadonlySet<string>, { heardFrom, bouncesFrom }: RigidMeasures): readonly Impact[] {
  const loudest = new Map<string, Contact>();
  for (const contact of contacts) {
    const { pair, total, meets, isNew } = contact;
    const least = touchedBefore.has(pair) ? bouncesFrom : heardFrom;
    if (total > 0 && isNew && meets > Math.max(least, loudest.get(pair)?.meets ?? 0)) loudest.set(pair, contact);
  }
  return [...loudest.values()].map(impactOf);
}

function effortOf({ at, lightness, ease }: Body, point: Vec3, toward: Vec3): number {
  const arm = sub(point, at);
  return lightness + dot(cross(applied(ease, cross(arm, toward)), arm), toward);
}

const isAtRest = ({ one, other }: Contact): boolean => other.motion !== 'kinematic' && other.isAsleep && (one === null || one.isAsleep);

export function createRigidWorld<Layer extends string>({ pullAt, meets, land = NO_LAND, measures = RIGID }: RigidSetting<Layer>): RigidWorld<Layer> {
  let bodies = new Map<BodyId, Body>();
  let joints = new Map<JointId, Joint>();
  let contacts = new Map<string, Contact>();
  let lastId = 0;

  const meeters = { land, meets: meets as (one: string, other: string) => boolean, measures };
  const bodyOf = (id: BodyId): Body => {
    const body = bodies.get(id);
    if (!body) throw new Error(`There is no rigid body ${id}`);
    return body;
  };
  const jointOf = (id: JointId): Joint => {
    const joint = joints.get(id);
    if (!joint) throw new Error(`There is no joint ${id}`);
    return joint;
  };
  const woken = (id: BodyId): Body => {
    const body = bodyOf(id);
    wake(body);
    return body;
  };
  const wakeEnds = ({ one, other }: Joint): void => [one.body, other.body].forEach(wake);
  const forgetContacts = (gone: ReadonlySet<Body>): void => {
    contacts = new Map([...contacts].filter(([, { one, other }]) => !gone.has(other) && (one === null || !gone.has(one))));
  };

  const step = (seconds: number): RigidStep => {
    const touchedBefore = new Set([...contacts.values()].filter(({ press }) => press.pushed > 0).map(({ pair }) => pair));
    const found = findContacts(bodies, joints.values(), contacts, meeters, seconds);
    contacts = new Map([...[...contacts.values()].filter(isAtRest), ...found.contacts].map((contact) => [contact.key, contact]));
    const held = [...joints].filter(([, { one, other }]) => found.moving.has(one.body) || found.moving.has(other.body));
    const stepping = { ...found, joints: held.map(([, joint]) => joint) };
    solveStep(stepping, pullAt, measures, seconds);
    const touching = new Set(found.contacts.filter(({ total }) => total > 0).flatMap(({ one, other }) => [one, other]));
    found.moving.forEach((body) => {
      Object.assign(body, { isTouching: touching.has(body), force: NOWHERE, twist: NOWHERE });
      if (body.motion === 'kinematic') Object.assign(body, { velocity: NOWHERE, spin: NOWHERE });
    });
    const broken = held.filter(([, joint]) => pulledWith(joint, secondsPerPart(seconds, measures)) > (joint.plan.bears ?? Infinity)).map(([id]) => id);
    broken.forEach((id) => joints.delete(id));
    fallAsleep(found.moving, found.contacts, stepping.joints, measures.still, seconds);
    return { impacts: heard(found.contacts, touchedBefore, measures), broken };
  };

  return {
    add: (plan) => {
      lastId += 1;
      bodies.set(lastId, createBody(lastId, plan));
      return lastId;
    },
    remove: (id) => {
      const body = bodyOf(id);
      [...contacts.values()].filter(({ one, other }) => one === body || other === body).forEach(({ one, other }) => [one, other].forEach((each) => each && wake(each)));
      joints = new Map([...joints].filter(([, joint]) => {
        const isKept = joint.one.body !== body && joint.other.body !== body;
        if (!isKept) wakeEnds(joint);
        return isKept;
      }));
      forgetContacts(new Set([body]));
      bodies.delete(id);
    },
    join: (plan) => {
      lastId += 1;
      joints.set(lastId, createJoint(plan, bodyOf(plan.one), bodyOf(plan.other)));
      return lastId;
    },
    unjoin: (id) => {
      wakeEnds(jointOf(id));
      joints.delete(id);
    },
    drive: (id, drive) => {
      const joint = jointOf(id);
      joint.drive = drive;
      wakeEnds(joint);
    },
    angles: (id) => anglesOf(jointOf(id)),
    motion: (id) => motionOf(bodyOf(id)),
    place: (id, motion) => {
      const body = woken(id);
      setMotion(body, { ...motionOf(body), ...motion });
      forgetContacts(new Set([body]));
    },
    lead: (id, { at, turn }, seconds) => {
      const body = bodyOf(id);
      if (body.motion !== 'kinematic') throw new Error(`Rigid body ${id} is ${body.motion}; only a kinematic one is led`);
      const arrives = add(at, rotateByQuaternion(turn, body.middle));
      body.velocity = scale(sub(arrives, body.at), 1 / seconds);
      body.spin = scale(turnedApart(body.turn, turn), 1 / seconds);
    },
    push: (id, force, at) => {
      const body = woken(id);
      body.force = add(body.force, force);
      if (at) body.twist = add(body.twist, cross(sub(at, body.at), force));
    },
    strike: (id, impulse, at) => {
      const body = woken(id);
      kick(body, impulse, at ?? body.at);
    },
    quicken: (id, at, toward, speed) => {
      const body = bodyOf(id);
      const way = normalize(toward);
      const missing = speed - dot(speedAt(body, at), way);
      if (missing <= 0 || body.motion !== 'dynamic') return false;
      wake(body);
      kick(body, scale(way, missing / effortOf(body, at, way)), at);
      return true;
    },
    isAsleep: (id) => bodyOf(id).isAsleep,
    isTouching: (id) => bodyOf(id).isTouching,
    touching: (id) => {
      const body = bodyOf(id);
      const others = [...contacts.values()].filter(({ press }) => press.pushed > 0).flatMap(({ one, other }) => (other === body && one ? [one.id] : one === body ? [other.id] : []));
      return [...new Set(others)];
    },
    awakeFor: (id) => bodyOf(id).awakeFor,
    awake: () => [...bodies.values()].filter(({ motion, isAsleep }) => motion === 'dynamic' && !isAsleep).length,
    step,
    carry: (ids, { point, direction }) => {
      const turned = turnToBasis(direction([1, 0, 0]), direction([0, 1, 0]), direction([0, 0, 1]));
      const carried = ids.map(bodyOf);
      carried.forEach((body) => {
        const { at, turn, velocity, spin } = motionOf(body);
        setMotion(body, { at: point(at), turn: joined(turned, turn), velocity: direction(velocity), spin: direction(spin) });
      });
      forgetContacts(new Set(carried));
    },
    keep: () => {
      const states = [...bodies.values()].map((body) => [body, stateOf(body)] as const);
      const held = [...joints].map(([id, joint]) => ({ id, joint, drive: joint.drive, pushed: allRows(joint).map(({ pushed }) => pushed) }));
      const pressed = [...contacts.values()].map((contact) => [contact, [contact.press, ...contact.slides].map(({ pushed }) => pushed)] as const);
      return () => {
        states.forEach(([body, state]) => Object.assign(body, state));
        bodies = new Map(states.map(([body]) => [body.id, body]));
        held.forEach(({ joint, drive, pushed }) => {
          joint.drive = drive;
          allRows(joint).forEach((row, index) => (row.pushed = pushed[index]!));
        });
        joints = new Map(held.map(({ id, joint }) => [id, joint]));
        pressed.forEach(([{ press, slides }, pushed]) => [press, ...slides].forEach((row, index) => (row.pushed = pushed[index]!)));
        contacts = new Map(pressed.map(([contact]) => [contact.key, contact]));
      };
    },
  };
}
