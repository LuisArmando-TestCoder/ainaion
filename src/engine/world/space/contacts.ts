/** @central What a radar sees from a place in space, and where it shows it. Every body of the map is a contact, and whoever else flies adds contacts of the same kind. A dial shows them by the axes it is given: those of the ship for a radar that turns with it, those of the rings for a map that stands still. Distance runs by its logarithm, so a rock beside the hull and a planet three million kilometres away stand on one dial. */
import { cross, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { Body } from './star-map.ts';

export const RADAR = { nearest: 120, farthest: 5e9, aimsWithin: 0.3 } as const;

export interface Contact<Kind extends string = string> {
  readonly kind: Kind;
  readonly toward: Vec3;
  readonly metres: number;
  readonly velocity: Vec3;
}

const AT_REST: Vec3 = [0, 0, 0];

export interface DialAxes {
  readonly aside: Vec3;
  readonly above: Vec3;
  readonly ahead: Vec3;
}

export interface DialSpot {
  readonly aside: number;
  readonly above: number;
  readonly ahead: number;
}

export const dialAxes = (ahead: Vec3, above: Vec3): DialAxes => ({ ahead, above, aside: normalize(cross(ahead, above)) });

export function contactAt<Kind extends string>(kind: Kind, apart: Vec3, radius = 0, velocity = AT_REST): Contact<Kind> {
  const away = Math.max(length(apart), 1e-6);
  return { kind, toward: scale(apart, 1 / away), metres: Math.max(0, away - radius), velocity };
}

export const bodyContacts = <Name extends string>(bodies: readonly Body<Name>[], place: Vec3): readonly Contact<Name>[] => bodies.map(({ name, at, radius }) => contactAt(name, sub(at, place), radius));

export function dialReach(metres: number): number {
  const { nearest, farthest } = RADAR;
  return Math.max(0, Math.min(1, Math.log(Math.max(metres, nearest) / nearest) / Math.log(farthest / nearest)));
}

export function spotOnDial({ toward, metres }: Contact, { aside, above, ahead }: DialAxes): DialSpot {
  const out = dialReach(metres);
  return { aside: dot(toward, aside) * out, above: dot(toward, above) * out, ahead: dot(toward, ahead) * out };
}

export function aimedContact<Kind extends string>(contacts: readonly Contact<Kind>[], nose: Vec3): Contact<Kind> | undefined {
  const within = contacts.filter(({ toward }) => dot(toward, nose) > Math.cos(RADAR.aimsWithin));
  return within.reduce<Contact<Kind> | undefined>((best, contact) => (best && dot(best.toward, nose) >= dot(contact.toward, nose) ? best : contact), undefined);
}

export const closingOn = ({ toward, velocity }: Contact, own: Vec3): number => dot(sub(own, velocity), toward);
