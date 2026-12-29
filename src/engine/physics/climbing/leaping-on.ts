/** @central An aimed leap from one hold to another. Space held gathers the body, the keys point, and letting go of Space throws it: the longer it gathered, the farther it flies. The landing spot is found on the surface before the feet leave it and is kept as a contact, so it may move while the body is in the air. Where nothing can be reached that way, no leap is planned and the body jumps off instead. */
import { add, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import type { Bones, Contact, Hide, Touched } from './hold.ts';
import type { HeldSpot, Holder, Holds } from './limbs.ts';
import { HOLDERS } from './limbs.ts';
import { CLIMBING } from './plan.ts';

export interface Flight {
  readonly from: Contact;
  readonly holds: Holds;
  readonly share: number;
  readonly lasts: number;
  readonly arc: number;
}

export interface Leap {
  readonly to: Touched;
  readonly flight: Omit<Flight, 'holds'>;
}

export interface Aim {
  readonly here: Touched;
  readonly way: Vec3;
  readonly gathers: number;
  readonly hangs: number;
}

const { leaps: LEAPS } = CLIMBING;
const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;
const arcOver = (metres: number): number => LEAPS.arc.least + LEAPS.arc.perMetre * metres;
const risen = (share: number): number => 1 - (1 - share) ** LEAPS.slowsBy;
const settled = (share: number): number => share * share * (3 - 2 * share);

export const leapReach = (gathers: number, hangs: number): number => mixed(LEAPS.nearest, LEAPS.farthest, gathers) * (1 - LEAPS.underRoof * hangs);
export const leapCost = (gathers: number): number => mixed(LEAPS.costs[0], LEAPS.costs[1], gathers);

function straightOn(hide: Hide, bones: Bones, here: Touched, toward: Vec3, reach: number): Touched | null {
  for (const share of LEAPS.tries) {
    const to = hide.beside(here, scale(toward, reach * share), LEAPS.lands, bones);
    if (to && distanceBetween(to.at, here.at) > reach * share * LEAPS.worthwhile) return to;
  }
  return null;
}

function roundTheBend(hide: Hide, bones: Bones, here: Touched, toward: Vec3, reach: number): Touched | null {
  let [at, way]: [Touched, Vec3] = [here, toward];
  for (let gone = 0; gone < reach; gone += LEAPS.strides) {
    const next = hide.beside(at, scale(way, LEAPS.strides), LEAPS.strides, bones);
    if (!next || dot(next.normal, here.normal) < LEAPS.facesAlike || distanceBetween(next.at, here.at) <= distanceBetween(at.at, here.at)) break;
    [at, way] = [next, normalize(tangentPart(way, next.normal))];
  }
  return distanceBetween(at.at, here.at) > LEAPS.strides / 2 ? at : null;
}

export function plannedLeap(hide: Hide, bones: Bones, { here, way, gathers, hangs }: Aim): Leap | null {
  const flat = tangentPart(way, here.normal);
  if (length(flat) < LEAPS.leastAim) return null;
  const toward = normalize(flat);
  const reach = leapReach(gathers, hangs);
  const isOpen = ({ at, normal }: Touched): boolean => !hide.isInside(add(mix(here.at, at, 0.5), scale(normalize(add(here.normal, normal)), arcOver(distanceBetween(at, here.at)))));
  const to = [straightOn, roundTheBend].map((look) => look(hide, bones, here, toward, reach)).find((found) => found !== null && isOpen(found));
  if (!to) return null;
  const far = distanceBetween(to.at, here.at);
  return { to, flight: { from: here.contact, share: 0, lasts: LEAPS.lasts.least + LEAPS.lasts.perMetre * far, arc: arcOver(far) } };
}

export const flownOn = (flight: Flight, seconds: number): Flight => ({ ...flight, share: Math.min(1, flight.share + seconds / flight.lasts) });

export function flightOffset({ from, share, arc }: Pick<Flight, 'from' | 'share' | 'arc'>, to: Touched, normal: Vec3, bones: Bones): Vec3 {
  return add(scale(sub(from.nowOn(bones).at, to.at), 1 - risen(share)), scale(normal, arc * 4 * share * (1 - share)));
}

export function flyingSpots({ from, holds, share }: Flight, to: Touched, after: Holds, body: Vec3, bones: Bones): Record<Holder, HeldSpot> {
  const left = from.nowOn(bones);
  return Object.fromEntries(HOLDERS.map((holder) => {
    const [was, is] = [holds[holder].to.nowOn(bones), after[holder].to.nowOn(bones)];
    const at = add(body, mix(sub(was.at, left.at), sub(is.at, to.at), settled(share)));
    return [holder, { at, normal: normalize(mix(was.normal, is.normal, settled(share))), from: at, to: at, share: 1 }];
  })) as unknown as Record<Holder, HeldSpot>;
}

export const landingVelocity = ({ from, lasts }: Flight, to: Touched, bones: Bones): Vec3 => scale(sub(to.at, from.nowOn(bones).at), LEAPS.landsWith / lasts);
