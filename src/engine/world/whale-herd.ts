/** @central The living herd. Two whales chase the sun for whoever watches, one at dawn and one at dusk, and a calf swims in the first one's wake; the others keep their rings. A chaser is steered, never placed: it always swims at its own pace, turns no tighter than its body allows and leans into turns slowly, aiming at a point a little ahead on the eight of whale-chase.ts. It widens or narrows its eight a little so that it is in the crossing when the sun is. Each path is planned a minute ahead and planned again while the watcher moves; what comes in the next few seconds never changes, so nothing jumps. Only a leap of the clock lays the herd down anew; a moment outside the plan is swum straight on, because a whale that stood still would have no heading and would break the fluid around it for good. */
import { add, cross, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Restore } from '../math/restore.ts';
import type { Temper, Throe } from '../math/throe.ts';
import type { Planet } from './planet.ts';
import { createPlanetTurn, type PlanetTurn } from './planet-turn.ts';
import { PLANET } from './terrain-params.ts';
import { ringPace, type Whale, whalePlace, WHALES } from './space-whale.ts';
import { type Eight, eightAt, eightFor, HALF_EIGHT, type Horizon, horizonOver, lengthBefore, phaseBefore, type Skyline, type SunMeeting, sunMeeting, type Twilight, WHALE_CHASE } from './whale-chase.ts';

export const WHALE_HERD = {
  stepSeconds: 0.5,
  keptSeconds: 30,
  settledSeconds: 4,
  plannedSeconds: 72,
  plansEverySeconds: 2,
  leapSeconds: 5,
  highestWatcher: 64,
  wake: { seconds: 15, aside: 22, below: 14 },
} as const;

interface Swimmer {
  readonly up: Vec3;
  readonly altitude: number;
  readonly heading: Vec3;
  readonly turning: number;
  readonly phase: number;
  readonly size: number;
}

interface Goal {
  readonly meeting: SunMeeting;
  readonly eight: Eight;
}

export interface WhaleHerd {
  readonly whales: readonly Whale[];
  readonly lay: (viewer: Vec3, seconds: number) => void;
  readonly step: (viewer: Vec3, seconds: number) => void;
  readonly stir: (whale: number, temper: Temper, seconds: number) => void;
  readonly keep: () => Restore;
}

const clamped = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));

function createChaser(whale: Whale, twilight: Twilight, horizon: Horizon, turn: PlanetTurn) {
  const pace = ringPace(whale);
  const reach = whale.lengthMetres * WHALE_CHASE.halfLengths;
  const tightestMetres = whale.lengthMetres * WHALE_CHASE.tightestLengths;
  const tightest = pace / tightestMetres;
  const lookahead = whale.lengthMetres * WHALE_CHASE.aheadLengths;
  const { stepSeconds } = WHALE_HERD;

  const goalFor = (viewer: Vec3, seconds: number): Goal => {
    const { seconds: meetsAt, sun } = sunMeeting(viewer, twilight, turn.sunSeconds(seconds), horizon);
    const meeting = { seconds: turn.lifeSeconds(meetsAt), sun };
    return { meeting, eight: eightFor(viewer, meeting.sun, whale.altitude, reach) };
  };

  const settled = ({ meeting, eight }: Goal, seconds: number): Swimmer => {
    const metres = (meeting.seconds - seconds) * pace;
    const loops = Math.max(1, Math.round(metres / (reach * HALF_EIGHT)));
    const size = clamped(metres / (loops * reach * HALF_EIGHT), WHALE_CHASE.smallest, WHALE_CHASE.largest);
    const phase = phaseBefore(-metres / (reach * size));
    const sized = { ...eight, reach: reach * size };
    const up = eightAt(sized, phase);
    const heading = normalize(tangentPart(sub(eightAt(sized, phase + 0.01), up), up));
    return { up, altitude: whale.altitude, heading, turning: 0, phase, size };
  };

  const sizeInTime = (swimmer: Swimmer, apart: number, metres: number): number => {
    const left = (metres - apart) / (reach * WHALE_CHASE.cutsCorners);
    if (left <= 0) return swimmer.size;
    const swum = lengthBefore(swimmer.phase);
    const firstCrossing = Math.floor(swum / HALF_EIGHT + 1);
    const loops = Math.max(0, Math.round((left + swum) / HALF_EIGHT - firstCrossing));
    const wanted = left / ((firstCrossing + loops) * HALF_EIGHT - swum);
    return clamped(wanted, WHALE_CHASE.smallest, WHALE_CHASE.largest);
  };

  const swum = (swimmer: Swimmer, { meeting, eight }: Goal, seconds: number): Swimmer => {
    const { up, altitude, heading } = swimmer;
    const sized = { ...eight, reach: reach * swimmer.size };
    const metresTo = (place: Vec3): number => altitude * Math.acos(clamped(dot(up, place), -1, 1));
    let { phase } = swimmer;
    const furthest = phase + (4 * pace * stepSeconds) / reach;
    const side = cross(up, heading);
    const offTo = (place: Vec3): number => Math.atan2(dot(place, side), dot(place, heading));
    const isPassed = (place: Vec3): boolean => metresTo(place) < lookahead || (metresTo(place) < 2 * tightestMetres && Math.abs(offTo(place)) > WHALE_CHASE.passedRadians);
    while (phase < furthest && isPassed(eightAt(sized, phase))) phase += WHALE_CHASE.phaseSteps;
    const aim = eightAt(sized, phase);
    const off = offTo(aim);
    const wanted = Math.abs(off) > Math.PI / 2 ? Math.sign(off) * tightest : (2 * pace * Math.sin(off)) / Math.max(lookahead, metresTo(aim));
    const turning = swimmer.turning + (clamped(wanted, -tightest, tightest) - swimmer.turning) * (1 - Math.exp(-stepSeconds / WHALE_CHASE.turnEaseSeconds));
    const moved = (pace * stepSeconds) / altitude;
    const onward = add(scale(up, Math.cos(moved)), scale(heading, Math.sin(moved)));
    const level = add(scale(heading, Math.cos(moved)), scale(up, -Math.sin(moved)));
    const resized = sizeInTime(swimmer, metresTo(aim), (meeting.seconds - seconds) * pace) - swimmer.size;
    const most = WHALE_CHASE.resizesPerSecond * stepSeconds;
    return {
      up: normalize(onward),
      altitude: altitude + (whale.altitude - altitude) * (1 - Math.exp(-WHALE_CHASE.climbsPerSecond * stepSeconds)),
      heading: normalize(tangentPart(rotateAround(level, normalize(onward), turning * stepSeconds), onward)),
      turning,
      phase,
      size: swimmer.size + clamped(resized, -most, most),
    };
  };

  let first = 0;
  let track: Swimmer[] = [];
  const planFrom = (kept: number, viewer: Vec3): void => {
    track.length = kept + 1;
    const until = kept + (WHALE_HERD.plannedSeconds / stepSeconds);
    let goal: Goal | undefined;
    for (let at = kept; at < until; at++) {
      const seconds = (first + at) * stepSeconds;
      if (!goal || seconds > goal.meeting.seconds + WHALE_CHASE.staysSeconds) goal = goalFor(viewer, seconds);
      track.push(swum(track[at]!, goal, seconds));
    }
  };
  const lay = (viewer: Vec3, seconds: number): void => {
    first = Math.floor((seconds - WHALE_HERD.keptSeconds) / stepSeconds);
    track = [settled(goalFor(viewer, first * stepSeconds), first * stepSeconds)];
    planFrom(0, viewer);
    planFrom((WHALE_HERD.keptSeconds + WHALE_HERD.settledSeconds) / stepSeconds, viewer);
  };
  const plan = (viewer: Vec3, seconds: number): void => {
    const oldest = Math.max(first, Math.floor((seconds - WHALE_HERD.keptSeconds) / stepSeconds));
    track.splice(0, oldest - first);
    first = oldest;
    planFrom(Math.ceil((seconds + WHALE_HERD.settledSeconds) / stepSeconds) - first, viewer);
  };
  const placeAt = (index: number): Vec3 => {
    const planned = clamped(index, 0, track.length - 1);
    const { up, altitude, heading } = track[planned]!;
    const beyond = ((index - planned) * pace * stepSeconds) / altitude;
    return scale(add(scale(up, Math.cos(beyond)), scale(heading, Math.sin(beyond))), altitude);
  };
  const swims = (seconds: number): Vec3 => {
    const at = seconds / stepSeconds - first;
    const index = Math.floor(at);
    const share = at - index;
    const [a, b, c, d] = [placeAt(index - 1), placeAt(index), placeAt(index + 1), placeAt(index + 2)];
    const curve = (axis: 0 | 1 | 2): number => {
      const [from, to] = [(c[axis] - a[axis]) / 2, (d[axis] - b[axis]) / 2];
      const rise = c[axis] - b[axis];
      return b[axis] + share * (from + share * (3 * rise - 2 * from - to + share * (from + to - 2 * rise)));
    };
    return [curve(0), curve(1), curve(2)];
  };
  const keep = (): Restore => {
    const kept = { first, track: [...track] };
    return () => ({ first, track } = kept);
  };
  return { whale: { ...whale, swims }, lay, plan, keep };
}

function inTheWakeOf(leader: Whale, calf: Whale): Whale {
  const { seconds: late, aside, below } = WHALE_HERD.wake;
  return {
    ...calf,
    swims: (seconds) => {
      const [before, at, after] = [-1, 0, 1].map((shift) => whalePlace(leader, seconds - late + shift)) as [Vec3, Vec3, Vec3];
      const up = normalize(at);
      return add(at, add(scale(normalize(cross(up, sub(after, before))), aside), scale(up, -below)));
    },
  };
}

const underTheHerd = (viewer: Vec3): Vec3 => scale(normalize(viewer), Math.min(length(viewer), PLANET.radius + WHALE_HERD.highestWatcher));

export function createWhaleHerd(planet: Planet, viewer: Vec3, now: number, skyline?: Skyline, planetTurn: PlanetTurn = createPlanetTurn()): WhaleHerd {
  const horizon = horizonOver(planet, skyline);
  const [mother, calf, evening, wanderer] = WHALES as readonly [Whale, Whale, Whale, Whale];
  const chasers = [createChaser(mother, 'dawn', horizon, planetTurn), createChaser(evening, 'dusk', horizon, planetTurn)] as const;
  let last = now;
  let planned = now;
  let turn = 0;
  let throes: readonly (Throe | null)[] = WHALES.map(() => null);
  const layAll = (from: Vec3, seconds: number): void => {
    chasers.forEach(({ lay }) => lay(underTheHerd(from), seconds));
    [last, planned] = [seconds, seconds];
  };
  layAll(viewer, now);
  return {
    whales: [chasers[0].whale, inTheWakeOf(chasers[0].whale, calf), chasers[1].whale, wanderer].map((whale, index) => ({ ...whale, throe: () => throes[index]! })),
    stir: (whale, temper, seconds) => {
      throes = throes.map((throe, index) => (index === whale ? { ...temper, begins: seconds } : throe));
    },
    lay: layAll,
    keep: () => {
      const kept = { last, planned, turn, throes };
      const restores = chasers.map(({ keep }) => keep());
      return () => {
        ({ last, planned, turn, throes } = kept);
        restores.forEach((restore) => restore());
      };
    },
    step: (from, seconds) => {
      if (Math.abs(seconds - last) > WHALE_HERD.leapSeconds) return layAll(from, seconds);
      last = seconds;
      if (seconds < planned + WHALE_HERD.plansEverySeconds / chasers.length) return;
      chasers[turn]!.plan(underTheHerd(from), seconds);
      turn = (turn + 1) % chasers.length;
      planned = seconds;
    },
  };
}
