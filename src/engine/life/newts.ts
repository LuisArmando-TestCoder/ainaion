/** @central The newts of the caves, on the same legs as the dune skink: a chain of a spine pulled by its head, feet that hold the rock until the hip has gone too far, and knees solved between the two. Each newt keeps to its den, a small patch of the drawn rock that says how high it is and where it may be trodden, on a floor, a wall or a roof, so a foot is never sent to a place it cannot rest on. They find their way round a hollow or a stone as every walker does (ways/), and the den learns each obstacle once. They wander, rest, and scurry off when the being comes close; only those near the being move at all. NEWT holds the body of a newt one metre long, NEWT_LIFE its habits. */
import type { Restore } from '../math/restore.ts';
import { tiltTo, type Tilt } from '../math/tilt.ts';
import { add, distanceBetween, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { createRng, type Rng } from '../rng/rng.ts';
import { createBody, stepBody, type CreatureBody } from './creature-body.ts';
import { legBones, legFrame } from './limb-motor.ts';
import type { BodyPlan } from './species.ts';
import type { Surface } from './surface.ts';
import { beside, type Cell, createKnownGround } from './ways/index.ts';

export const NEWT = {
  segment: 0.1,
  spineHeights: [0.105, 0.115, 0.115, 0.11, 0.105, 0.105, 0.1, 0.08, 0.058, 0.04, 0.028],
  legs: [{ spineIndex: 3, ahead: 0.03 }, { spineIndex: 6, ahead: 0.03 }],
  hipHalfWidth: 0.045,
  upperLeg: 0.115,
  lowerLeg: 0.115,
  footSpread: 0.13,
  stepLift: 0.05,
  stepTrigger: 0.075,
  maxLead: 0.07,
  stepSeconds: 0.26,
  quickestStepSeconds: 0.12,
  undulation: 0.75,
  undulationRate: 1.7,
  turnRadius: 0.38,
  acceleration: 1.6,
} as const;

export const NEWT_LIFE = {
  seed: 7021,
  wakesWithin: 60,
  pace: 0.24,
  scurry: 0.75,
  startledWithin: 1.5,
  calmBeyond: 2.4,
  arrivesWithin: 0.22,
  givesUpAfter: 14,
  rests: [1.5, 6],
  goesOn: 0.35,
  tries: 10,
  feels: [0.15, 0.4],
  waysRound: [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.5, -2.5],
  toes: 0.06,
  longestStep: 0.05,
} as const;

export const NEWT_ROW_VECTORS = NEWT.spineHeights.length + NEWT.legs.length * 2 * 3;
export const NEWT_ROW_FLOATS = NEWT_ROW_VECTORS * 4;

export interface Dens {
  readonly side: number;
  readonly cell: number;
  readonly homes: Float32Array;
  readonly heights: Float32Array;
  readonly open: Uint8Array;
}

export const DEN_HOME_FLOATS = 9;

export interface NewtSpace {
  readonly radius: number;
  readonly worldOf: (at: Vec3) => Vec3;
  readonly localOf: (world: Vec3) => Vec3;
}

export interface Den {
  readonly surface: Surface;
  readonly heightAt: (x: number, z: number) => number;
  readonly isOpen: (x: number, z: number) => boolean;
  readonly nearestOpen: (to: Vec3) => Vec3;
  readonly wayTo: (from: Vec3, to: Vec3) => readonly Vec3[] | undefined;
}

export interface Newt {
  readonly plan: BodyPlan;
  readonly den: Den;
  readonly home: Vec3;
  readonly tilt: Tilt;
  readonly roams: number;
  readonly pace: number;
  readonly size: number;
  readonly rng: Rng;
  readonly body: CreatureBody;
  readonly goal: Vec3 | undefined;
  readonly way: readonly Vec3[];
  readonly until: number;
  readonly isStartled: boolean;
}

export interface Newts {
  readonly keep: () => Restore;
  readonly step: (being: Vec3, seconds: number) => void;
  readonly each: () => readonly Newt[];
  readonly rows: () => Float32Array;
  readonly middles: () => readonly Vec3[];
}

export function newtPlan(size: number): BodyPlan {
  const { segment, spineHeights, legs, hipHalfWidth, upperLeg, lowerLeg, footSpread, stepLift, stepTrigger, maxLead, stepSeconds, quickestStepSeconds, undulation, undulationRate, acceleration } = NEWT;
  return {
    segment: segment * size,
    spineHeights: spineHeights.map((height) => height * size),
    legs: legs.map(({ spineIndex, ahead }) => ({ spineIndex, ahead: ahead * size })),
    hipHalfWidth: hipHalfWidth * size,
    upperLeg: upperLeg * size,
    lowerLeg: lowerLeg * size,
    footSpread: footSpread * size,
    stepLift: stepLift * size,
    stepTrigger: stepTrigger * size,
    maxLead: maxLead * size,
    stepSeconds,
    quickestStepSeconds,
    undulation,
    undulationRate: undulationRate / size,
    turnRate: 0,
    acceleration,
  };
}

function nearestTo({ side, cell }: Dens, to: Vec3, home: Vec3, isTrodden: (at: Cell) => boolean): Cell | undefined {
  const middle = (side - 1) / 2;
  const [column, row] = [(to[0] - home[0]) / cell + middle, (to[2] - home[2]) / cell + middle];
  let [best, nearest]: [Cell | undefined, number] = [undefined, Infinity];
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const away = Math.hypot(i - column, j - row);
      if (away < nearest && isTrodden({ i, j })) [best, nearest] = [{ i, j }, away];
    }
  }
  return best;
}

function denOf(dens: Dens, index: number, home: Vec3, space: NewtSpace): Den {
  const { side, cell } = dens;
  const first = index * side * side;
  const [left, near] = [home[0] - ((side - 1) / 2) * cell, home[2] - ((side - 1) / 2) * cell];
  const within = (place: number): number => Math.max(0, Math.min(side - 1.001, place));
  const heightAt = (x: number, z: number): number => {
    const [u, v] = [within((x - left) / cell), within((z - near) / cell)];
    const [column, row] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [u - column, v - row];
    const at = first + row * side + column;
    const { heights } = dens;
    return (heights[at]! * (1 - s) + heights[at + 1]! * s) * (1 - t) + (heights[at + side]! * (1 - s) + heights[at + side + 1]! * s) * t;
  };
  const cellAt = (x: number, z: number): Cell => ({ i: Math.round((x - left) / cell), j: Math.round((z - near) / cell) });
  const isTrodden = ({ i, j }: Cell): boolean => i >= 0 && j >= 0 && i < side && j < side && dens.open[first + j * side + i] === 1;
  const spotAt = ({ i, j }: Cell): Vec3 => [left + i * cell, home[1], near + j * cell];
  const ground = createKnownGround({ mayStep: (from, way) => isTrodden(from) && isTrodden(beside(from, way)) });
  const nearest = (to: Vec3): Cell => nearestTo(dens, to, home, isTrodden) ?? cellAt(to[0], to[2]);
  return {
    heightAt,
    isOpen: (x, z) => isTrodden(cellAt(x, z)),
    nearestOpen: (to) => spotAt(nearest(to)),
    wayTo: (from, to) => {
      const { cells, reaches } = ground.wayOver(nearest(from), cellAt(to[0], to[2]));
      return reaches ? cells.slice(1).map(spotAt) : undefined;
    },
    surface: {
      under: (direction) => {
        const [x, , z] = space.localOf(scale(direction, space.radius));
        return { radius: space.radius + heightAt(x, z) };
      },
    },
  };
}

const level = (from: Vec3, to: Vec3): number => Math.hypot(to[0] - from[0], to[2] - from[2]);

function goalFor({ rng, home, roams, den }: Newt, head: Vec3, fears: Vec3 | undefined): Vec3 | undefined {
  let best: Vec3 | undefined;
  let farthest = -Infinity;
  for (let attempt = 0; attempt < NEWT_LIFE.tries; attempt++) {
    const [turn, metres] = [rng() * 2 * Math.PI, roams * Math.sqrt(rng())];
    const goal: Vec3 = [home[0] + Math.cos(turn) * metres, home[1], home[2] + Math.sin(turn) * metres];
    if (!den.isOpen(goal[0], goal[2]) || level(goal, head) < NEWT_LIFE.arrivesWithin * 2) continue;
    if (!fears) return goal;
    const safety = level(goal, fears);
    if (safety > farthest) [best, farthest] = [goal, safety];
  }
  return best;
}

function feelsClear({ den }: Newt, head: Vec3, goal: Vec3): Vec3 | undefined {
  const ahead = Math.atan2(goal[2] - head[2], goal[0] - head[0]);
  for (const aside of NEWT_LIFE.waysRound) {
    const [x, z] = [Math.cos(ahead + aside), Math.sin(ahead + aside)];
    if (NEWT_LIFE.feels.every((metres) => den.isOpen(head[0] + x * metres, head[2] + z * metres))) return [x, 0, z];
  }
  return undefined;
}

export function stepNewt(newt: Newt, beside: Vec3, now: number, seconds: number, space: NewtSpace): Newt {
  const { rng, body } = newt;
  const being = add(newt.home, newt.tilt.back(sub(beside, newt.home)));
  const head = space.localOf(body.spine[0]!);
  const metres = distanceBetween(head, being);
  const isStartled = metres < (newt.isStartled ? NEWT_LIFE.calmBeyond : NEWT_LIFE.startledWithin);
  let { goal, way, until } = newt;
  if (goal && (level(head, goal) < NEWT_LIFE.arrivesWithin || now > until)) {
    goal = undefined;
    until = now + (rng() < NEWT_LIFE.goesOn ? 0 : NEWT_LIFE.rests[0] + rng() * (NEWT_LIFE.rests[1] - NEWT_LIFE.rests[0]));
  }
  if ((isStartled && (!newt.isStartled || !goal)) || (!goal && now >= until)) {
    goal = goalFor(newt, head, isStartled ? being : undefined);
    way = (goal && newt.den.wayTo(head, goal)) ?? [];
    if (way.length === 0) goal = undefined;
    until = now + (goal ? NEWT_LIFE.givesUpAfter : 1);
  }
  if (way.length > 1 && level(head, way[0]!) < NEWT_LIFE.arrivesWithin) way = way.slice(1);
  const onward = goal && feelsClear(newt, head, way.length > 1 ? way[0]! : goal);
  if (goal && !onward) [goal, until] = [undefined, now + 0.5];
  const speed = onward ? (isStartled ? NEWT_LIFE.scurry : NEWT_LIFE.pace) * newt.pace : 0;
  const toward = onward ? sub(space.worldOf(add(head, onward)), body.spine[0]!) : body.heading;
  const plan = { ...newt.plan, turnRate: Math.max(body.speed, speed / 2) / (NEWT.turnRadius * newt.size) };
  return { ...newt, goal, way, until, isStartled, body: stepBody(plan, body, { toward, speed }, seconds, newt.den.surface) };
}

function packNewt({ plan, body, den, size, home, tilt }: Newt, space: NewtSpace, rows: Float32Array, from: number): void {
  let at = from;
  const put = (local: Vec3, own: number): void => {
    rows.set(add(home, tilt.onto(sub(local, home))), at);
    rows[at + 3] = own;
    at += 4;
  };
  for (const point of body.spine) put(space.localOf(point), 0);
  for (const leg of body.legs) {
    const frame = legFrame(plan, body.spine, leg);
    const { hip, knee, foot } = legBones(plan, leg, frame);
    const sole = space.localOf(foot);
    const tip = space.localOf(add(foot, scale(frame.forward, NEWT_LIFE.toes * size)));
    put(space.localOf(hip), 0);
    put(space.localOf(knee), 0);
    put(sole, (den.heightAt(tip[0], tip[2]) - den.heightAt(sole[0], sole[2])) / Math.max(level(sole, tip), 1e-6));
  }
}

export function createNewts(dens: Dens, space: NewtSpace): Newts {
  const count = dens.homes.length / DEN_HOME_FLOATS;
  const rows = new Float32Array(count * NEWT_ROW_FLOATS);
  let now = 0;
  const newts = Array.from({ length: count }, (_, index): Newt => {
    const [x, y, z, size, roams, pace, ...out] = dens.homes.subarray(index * DEN_HOME_FLOATS, (index + 1) * DEN_HOME_FLOATS) as unknown as [number, number, number, number, number, number, ...Vec3];
    const home: Vec3 = [x, y, z];
    const den = denOf(dens, index, home, space);
    const rng = createRng(NEWT_LIFE.seed + index);
    const plan = newtPlan(size);
    const start = den.nearestOpen(home);
    const turn = rng() * 2 * Math.PI;
    const at = space.worldOf(start);
    const heading = normalize(sub(space.worldOf(add(start, [Math.cos(turn), 0, Math.sin(turn)])), at));
    return { plan, den, home, tilt: tiltTo(out), roams, pace, size, rng, body: createBody(plan, at, heading, den.surface), goal: undefined, way: [], until: rng() * NEWT_LIFE.rests[1], isStartled: false };
  });
  newts.forEach((newt, index) => packNewt(newt, space, rows, index * NEWT_ROW_FLOATS));
  return {
    each: () => newts,
    rows: () => rows,
    middles: () => newts.map((_, index) => [...rows.subarray(index * NEWT_ROW_FLOATS + 16, index * NEWT_ROW_FLOATS + 19)] as unknown as Vec3),
    keep: () => {
      const kept = { now, newts: [...newts] };
      return () => {
        now = kept.now;
        kept.newts.forEach((newt, index) => {
          if (newts[index] === newt) return;
          newts[index] = newt;
          packNewt(newt, space, rows, index * NEWT_ROW_FLOATS);
        });
      };
    },
    step: (being, seconds) => {
      const passed = Math.min(seconds, NEWT_LIFE.longestStep);
      now += passed;
      newts.forEach((newt, index) => {
        if (distanceBetween(newt.home, being) > NEWT_LIFE.wakesWithin) return;
        newts[index] = stepNewt(newt, being, now, passed, space);
        packNewt(newts[index]!, space, rows, index * NEWT_ROW_FLOATS);
      });
    },
  };
}
