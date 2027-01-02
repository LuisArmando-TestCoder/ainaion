/** @central Finds everything that touches or is about to. It goes round the bodies that are awake and asks each for the land under it, for every other body its layer meets, and for the bodies it is joined to. Whoever is met asleep is woken and asked in turn, so one step wakes a whole pile. What sleeps, and what stands far off, is asked nothing but one distance. */
import { rotateByQuaternion } from '../../math/dual-quaternion.ts';
import { add, distanceBetween, dot, length, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Body, type Felt, isLed, placedParts, speedAt } from './body.ts';
import { type Contact, newContact, noteContact, type Pressing } from './contact.ts';
import type { Joint } from './joint.ts';
import type { Land, Met } from './land.ts';
import type { RigidMeasures } from './measures.ts';
import { meetingsOf } from './meeting.ts';
import type { Part } from './shape.ts';

export interface Meeters {
  readonly land: Land;
  readonly meets: (one: string, other: string) => boolean;
  readonly measures: Pick<RigidMeasures, 'looksAhead' | 'feltAgain'>;
}

export interface Found {
  readonly moving: ReadonlySet<Body>;
  readonly contacts: readonly Contact[];
}

export function wake(body: Body): void {
  if (body.motion !== 'dynamic') return;
  if (body.isAsleep) body.awakeFor = 0;
  [body.isAsleep, body.stillFor] = [false, 0];
}

function goneOn(known: ReadonlyMap<string, Contact>, one: Body | null, other: Body, pressing: Pressing): Contact {
  const pair = `${one?.id ?? 'land'}:${other.id}`;
  const key = `${pair}:${pressing.feature}`;
  const contact = known.get(key) ?? newContact(key, pair, other);
  noteContact(contact, one, other, pressing);
  return contact;
}

function feltAgain({ sees }: Land, last: Felt | undefined, point: Vec3, moves: Vec3, within: number, { steps, moves: most }: Meeters['measures']['feltAgain']): Felt | undefined {
  if (sees === undefined || !last || last.age >= steps) return undefined;
  const strays = distanceBetween(point, last.point) + length(moves);
  if (strays > (last.met ? most : sees - within)) return undefined;
  return { ...last, age: last.age + 1 };
}

function metFrom({ met, point: from }: Felt, point: Vec3, moves: Vec3, within: number): Met | null {
  if (!met) return null;
  const gap = met.gap + dot(sub(point, from), met.normal);
  return gap + dot(moves, met.normal) < within ? { ...met, gap } : null;
}

function onLand(body: Body, land: Land, known: ReadonlyMap<string, Contact>, { looksAhead, feltAgain: again }: Meeters['measures'], seconds: number): readonly Contact[] {
  const before = body.felt;
  body.felt = [];
  if (land.isFar(body.at, scale(body.velocity, seconds), body.reach + looksAhead)) return [];
  const feels = body.feelers.map(({ at, radius }, feature) => {
    const point = add(body.at, rotateByQuaternion(body.turn, at));
    const [moves, within] = [scale(speedAt(body, point), seconds), radius + looksAhead];
    const felt = feltAgain(land, before[feature], point, moves, within, again) ?? { point, met: land.meets(body.at, point, moves, within), age: 0 };
    return { felt, point, radius, met: land.sees === undefined ? felt.met : metFrom(felt, point, moves, within) };
  });
  body.felt = feels.map(({ felt }) => felt);
  return feels.flatMap(({ met, point, radius }, feature) => {
    return met ? [goneOn(known, null, body, { feature, at: sub(point, scale(met.normal, radius)), normal: met.normal, gap: met.gap - radius, ...(met.friction !== undefined && { friction: met.friction }) })] : [];
  });
}

function closesIn(one: Body, other: Body, seconds: number): number {
  return (distanceBetween(one.velocity, other.velocity) + length(one.spin) * one.reach + length(other.spin) * other.reach) * seconds;
}

function createPlacing(): (body: Body) => readonly Part[] {
  const placed = new Map<Body, readonly Part[]>();
  return (body) => {
    const parts = placed.get(body) ?? placedParts(body);
    placed.set(body, parts);
    return parts;
  };
}

interface Mates {
  readonly held: ReadonlyMap<Body, ReadonlySet<Body>>;
  readonly parted: ReadonlyMap<Body, ReadonlySet<Body>>;
}

function matesOf(joints: Iterable<Joint>): Mates {
  const [held, parted] = [new Map<Body, Set<Body>>(), new Map<Body, Set<Body>>()];
  const note = (mates: Map<Body, Set<Body>>, body: Body, mate: Body): void => void mates.set(body, (mates.get(body) ?? new Set()).add(mate));
  for (const { one, other, plan } of joints) {
    for (const mates of plan.touch ? [held] : [held, parted]) {
      note(mates, one.body, other.body);
      note(mates, other.body, one.body);
    }
  }
  return { held, parted };
}

export function findContacts(bodies: ReadonlyMap<number, Body>, joints: Iterable<Joint>, known: ReadonlyMap<string, Contact>, { land, meets, measures }: Meeters, seconds: number): Found {
  const placedOnce = createPlacing();
  const mates = matesOf(joints);
  const moving = new Set([...bodies.values()].filter((body) => isLed(body) || (body.motion === 'dynamic' && !body.isAsleep)));
  const asked = new Set<Body>();
  const contacts: Contact[] = [];
  const join = (body: Body): void => {
    if (body.motion !== 'dynamic' || moving.has(body)) return;
    wake(body);
    moving.add(body);
  };
  const mayMeet = (one: Body, other: Body): boolean => (one.motion === 'dynamic' || other.motion === 'dynamic') && meets(one.layer, other.layer) && mates.parted.get(one)?.has(other) !== true;
  for (const body of moving) {
    asked.add(body);
    if (body.motion === 'dynamic') contacts.push(...onLand(body, body.land ?? land, known, measures, seconds));
    for (const other of bodies.values()) {
      if (asked.has(other) || !mayMeet(body, other)) continue;
      const within = measures.looksAhead + closesIn(body, other, seconds);
      if (distanceBetween(body.at, other.at) > body.reach + other.reach + within) continue;
      const touching = meetingsOf(placedOnce(body), placedOnce(other), within).map((meeting) => goneOn(known, body, other, meeting));
      if (touching.length > 0) join(other);
      contacts.push(...touching);
    }
    mates.held.get(body)?.forEach(join);
  }
  return { moving, contacts };
}
