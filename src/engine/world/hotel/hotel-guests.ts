/** @central The guests of the hotels: medusas that drift through the rooms, the halls, the stairs and the hallways. Each stays in the free air that hotel-guest-places.ts found for it, so it never swims through a wall or a chair, and wanders there by slow waves that never quite repeat. It slips aside, inside the same air, for whoever walks by, and back once they are past. A guest is present only while a look can reach the cell it is in, through open doors and through windows from near outside, and nobody else is reckoned with or drawn. */
import { smoothstep } from '../../math/smoothstep.ts';
import { add, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import type { Restore } from '../../math/restore.ts';
import type { BuiltFrame } from '../bridges/index.ts';
import type { Block } from '../burrow/index.ts';
import { liftAt, type Medusa, type MedusaPose } from '../medusa.ts';
import { MEDUSA_DANCE, MEDUSA_SHOAL } from '../medusa-shoal.ts';
import { hangsBelow } from '../medusa-visit.ts';
import type { RootSpace } from '../roots/root-space.ts';
import { openness } from './hotel-doors.ts';
import { guestsOf, type HotelGuest } from './hotel-guest-places.ts';
import type { HotelSpot } from './hotel-measures.ts';
import { type Hotel, HOTELS, spotInHotel, worldOfHotel } from './hotels.ts';

export const HOTEL_GUEST_SWIM = {
  pace: 0.26,
  quickest: 0.42,
  uneven: [1, 0.83, 0.71],
  spins: 0.09,
  seenWithin: [52, 70],
  yields: { clear: 0.95, ways: 12, costs: { walker: 8, turning: 1 }, spring: 7, damping: 5, fastest: 1.6 },
} as const;

const S = HOTEL_GUEST_SWIM;
const TAU = 2 * Math.PI;
const AXES = [0, 1, 2] as const;
const STILL: Vec3 = [0, 0, 0];
const WAVES = [0.13, 0.47, 0.79] as const;

const perAxis = (value: (axis: 0 | 1 | 2) => number): Vec3 => [value(0), value(1), value(2)];
const kept = ({ low, high }: Block, spot: Vec3): Vec3 => perAxis((axis) => Math.min(high[axis], Math.max(low[axis], spot[axis])));

interface Aside {
  readonly off: Vec3;
  readonly pace: Vec3;
}

interface Drift {
  readonly at: Vec3;
  readonly pace: Vec3;
  readonly turning: Vec3;
}

export function driftOf({ drifts: { low, high }, own }: HotelGuest, life: number): Drift {
  const waves = AXES.map((axis) => {
    const half = (high[axis] - low[axis]) / 2;
    const rate = Math.min(S.quickest, S.pace / Math.max(half, 1e-6)) * S.uneven[axis];
    const turn = (own * 7 + WAVES[axis]) * TAU + life * rate;
    return { at: low[axis] + half * (1 + Math.sin(turn)), pace: half * rate * Math.cos(turn), turning: -half * rate * rate * Math.sin(turn) };
  });
  return { at: perAxis((axis) => waves[axis]!.at), pace: perAxis((axis) => waves[axis]!.pace), turning: perAxis((axis) => waves[axis]!.turning) };
}

const flat = ([ahead, , aside]: Vec3): Vec3 => [ahead, 0, aside];
const beside = (one: Vec3, other: Vec3): number => length(flat(sub(one, other)));

export function madeWay(guest: HotelGuest, { off, pace }: Aside, base: Vec3, walker: HotelSpot, seconds: number): Aside {
  const { clear, ways, costs, spring, damping, fastest } = S.yields;
  const { medusa, drifts } = guest;
  const now = kept(drifts, add(base, off));
  const isMet = walker[1] < now[1] + medusa.radius && walker[1] + MEDUSA_DANCE.walker.tall > now[1] - hangsBelow(medusa);
  const costOf = (place: Vec3): number => costs.walker * Math.max(0, clear - beside(place, walker)) + costs.turning * beside(place, now);
  const free = isMet && beside(base, walker) < clear ? Array.from({ length: ways }, (_, way) => kept(drifts, [walker[0] + clear * Math.cos((way / ways) * TAU), base[1], walker[2] + clear * Math.sin((way / ways) * TAU)])) : [];
  const wanted = sub(free.reduce((best, place) => (costOf(place) < costOf(best) ? place : best), base), base);
  const quicker = add(pace, scale(sub(scale(sub(wanted, off), spring), scale(pace, damping)), seconds));
  const slowed = scale(quicker, Math.min(1, fastest / Math.max(length(quicker), 1e-9)));
  return { off: sub(kept(drifts, add(base, add(off, scale(slowed, seconds)))), base), pace: slowed };
}

export interface HotelGuests {
  readonly medusas: readonly Medusa[];
  readonly step: (walker: Vec3, eye: Vec3, seconds: number) => void;
  readonly poses: (blend: number) => readonly MedusaPose[];
  readonly keep: () => Restore;
}

function guestsOfOne(hotel: Hotel, frame: BuiltFrame, seconds: number): HotelGuests {
  const guests = guestsOf(hotel);
  const turned = ([ahead, up, aside]: Vec3): Vec3 => add(scale(frame.ahead, ahead), add(scale(frame.up, up), scale(frame.aside, aside)));
  const nobodyYields: readonly Aside[] = guests.map(() => ({ off: STILL, pace: STILL }));
  let [was, life] = [seconds, seconds];
  let [before, asides] = [nobodyYields, nobodyYields];
  let presences: readonly number[] = guests.map(() => 0);

  const presentFor = (eye: HotelSpot, walker: HotelSpot): readonly number[] => {
    const [near, far] = S.seenWithin;
    if (length(sub(eye, hotel.ball.centre)) > hotel.ball.radius + far) return guests.map(() => 0);
    const { cells } = hotel.seenFrom(eye, [], (doorway) => openness(doorway, [eye, walker]) > 0);
    return guests.map((guest) => (cells.has(guest.cell) ? 1 - smoothstep(near, far, length(sub(driftOf(guest, life).at, eye))) : 0));
  };

  const posed = (guest: HotelGuest, now: number, { off, pace }: Aside, presence: number): MedusaPose => {
    const { medusa, drifts, own } = guest;
    const { leansPerPace, mostLean, bendSeconds, mostBend, sways } = MEDUSA_DANCE;
    const drift = driftOf(guest, now);
    const lean = scale(flat(add(drift.pace, pace)), leansPerPace);
    const axis = normalize(add([0, 1, 0], scale(lean, Math.min(1, mostLean / Math.max(length(lean), 1e-9)))));
    const spun = own * TAU + now * S.spins * (own < 0.5 ? -1 : 1);
    const swaying: Vec3 = [sways * Math.sin(now * 0.43 + own * 50), 0, sways * Math.sin(now * 0.31 + own * 50)];
    const bend = tangentPart(add(scale(flat(drift.turning), leansPerPace * bendSeconds), swaying), axis);
    const beat = now / medusa.beatSeconds + medusa.startsAt;
    return {
      at: worldOfHotel(frame, add(kept(drifts, add(drift.at, off)), scale(axis, medusa.radius * liftAt(beat)))),
      axis: turned(axis),
      side: turned(normalize(tangentPart([Math.cos(spun), 0, Math.sin(spun)], axis))),
      bend: turned(scale(bend, Math.min(1, mostBend / Math.max(length(bend), 1e-9)))),
      beat,
      presence,
    };
  };

  return {
    medusas: guests.map(({ medusa }) => medusa),
    step: (walkerAt, eyeAt, next) => {
      const passed = next - life;
      const [walker, eye] = [spotInHotel(frame, walkerAt), spotInHotel(frame, eyeAt)];
      const isLeap = passed < 0 || passed > MEDUSA_SHOAL.leapSeconds;
      [was, life] = [isLeap ? next : life, next];
      presences = presentFor(eye, walker);
      before = isLeap ? nobodyYields : asides;
      asides = before.map((aside, nth) => (presences[nth]! > 0 && passed > 0 ? madeWay(guests[nth]!, aside, driftOf(guests[nth]!, life).at, walker, Math.min(passed, MEDUSA_SHOAL.leapSeconds)) : aside));
    },
    poses: (blend) =>
      guests.map((guest, nth) => {
        const [from, to] = [before[nth]!, asides[nth]!];
        return posed(guest, was + (life - was) * blend, { off: mix(from.off, to.off, blend), pace: mix(from.pace, to.pace, blend) }, presences[nth]!);
      }),
    keep: () => {
      const held = { was, life, before, asides, presences };
      return () => ({ was, life, before, asides, presences } = held);
    },
  };
}

export function createHotelGuests(space: Pick<RootSpace, 'worldOf' | 'across' | 'inward'>, seconds: number): HotelGuests {
  const each = HOTELS.map((hotel) => guestsOfOne(hotel, hotel.frameIn(space), seconds));
  return {
    medusas: each.flatMap(({ medusas }) => medusas),
    step: (walker, eye, life) => each.forEach(({ step }) => step(walker, eye, life)),
    poses: (blend) => each.flatMap(({ poses }) => poses(blend)),
    keep: () => {
      const restores = each.map(({ keep }) => keep());
      return () => restores.forEach((restore) => restore());
    },
  };
}
