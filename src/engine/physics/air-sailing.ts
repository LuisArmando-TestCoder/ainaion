/** @central How a hull sails the air. Air is one more water to it: oars, drag and current stay those of the boat, the wind is the current, and only the height, which water never asks for, is decided here. From the glider it has the rest: it leans into a turn, lifts its bow as it climbs, trades height for way and rides the wind that a slope turns upward. Let be, it neither climbs nor sinks. `airBeneath` reads what lies under and over the hull on any ground, `stepAloft` moves the height by it, and a hull that comes down on open water is afloat again. Over land it never lands with somebody aboard, but hovers a hand above, and settles once it is left. */
import { add, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { ROWBOAT } from '../world/rowboat.ts';
import type { Carried, FloatWorld } from './floating.ts';
import { ridgeLift } from './ridge-lift.ts';
import type { Ground } from './walker.ts';

export const SAILING = {
  risesAfter: 8,
  underWayFrom: 0.5,
  risesTo: 2.4,
  climbs: 1.05,
  settles: 0.8,
  eases: 1.3,
  slowsBy: 1.1,
  gentlest: 0.06,
  highest: 90,
  slowsUnderSky: 0.3,
  leavesWaterOver: 0.4,
  touches: 0.02,
  over: { land: 0.13, water: 0.35 },
  lifts: { perMetre: 2, most: 2, quickest: 3 },
  looksAhead: [0.8, 1.6],
  climbsOver: 2.5,
  crown: 1,
  headroom: 1.4,
  leans: { ahead: 1.5, aside: 0.6, most: 0.35, until: 0.8 },
  drifts: 0.35,
  strongestWind: 9,
  rides: 0.25,
  way: { perClimb: 45, most: 60 },
  trimPerClimb: 0.13,
  banksPerTurn: 0.2,
  bobs: 2.5,
  drags: 4,
  stillUnder: 0.01,
  leavesUnder: 0.75,
  thrust: { hovers: 0.35, climbs: 0.65, settles: 0.12 },
} as const;

export type SailGoal = 'rise' | 'free' | 'settle';

export interface Aloft {
  readonly goal: SailGoal;
  readonly climb: number;
  readonly share: number;
  readonly above: number;
  readonly lean: { readonly pitch: number; readonly roll: number };
  readonly isGrounded: boolean;
  readonly isOverWater: boolean;
}

export interface SailingHull {
  readonly up: Vec3;
  readonly bow: Vec3;
  readonly port: Vec3;
  readonly radius: number;
  readonly velocity: Vec3;
}

export type HullSpot = readonly [x: number, z: number];

export interface AirBeneath {
  readonly ground: Ground;
  readonly floor: number;
  readonly water: number | null;
  readonly lean: Aloft['lean'];
  readonly updraft: number;
  readonly isRoofed: () => boolean;
}

export interface SailAsk {
  readonly climbs: number;
  readonly isManned: boolean;
}

export const LEAVING_WATER: Aloft = { goal: 'rise', climb: 0, share: 0, above: 0, lean: { pitch: 0, roll: 0 }, isGrounded: false, isOverWater: true };

const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));
const spotOf = ({ up, bow, port, radius }: SailingHull, [x, z]: HullSpot): Vec3 => normalize(add(scale(up, radius), add(scale(port, x), scale(bow, z))));

export function groundBeside({ up, radius }: Pick<SailingHull, 'up' | 'radius'>, groundAt: FloatWorld['groundAt']): Ground {
  return groundAt(scale(up, radius + SAILING.crown));
}

function levelOfWater({ up, radius }: SailingHull, ground: Ground, waterAt: FloatWorld['waterAt']): number {
  const level = Math.max(ground.sea ?? -Infinity, waterAt(scale(up, radius))?.radius ?? -Infinity);
  return level > radius + SAILING.over.water ? -Infinity : level;
}

export function hasRoof(hull: SailingHull, probes: readonly HullSpot[], groundAt: FloatWorld['groundAt']): boolean {
  const { crown, headroom } = SAILING;
  const raised = scale(hull.up, hull.radius + crown + headroom);
  const [near, over] = [groundBeside(hull, groundAt), groundAt(raised)];
  if (over.isSolid?.(raised)) return true;
  return [[0, 0] as const, ...probes].some((probe) => {
    const spot = spotOf(hull, probe);
    return over.under(spot).radius > hull.radius + crown && near.under(spot).radius <= hull.radius;
  });
}

export function airBeneath(hull: SailingHull, probes: readonly HullSpot[], { groundAt, waterAt }: FloatWorld, wind: Vec3): AirBeneath {
  const { leans, climbsOver, looksAhead } = SAILING;
  const ground = groundBeside(hull, groundAt);
  const level = levelOfWater(hull, ground, waterAt);
  const heightAt = (direction: Vec3): number => ground.under(direction).radius;
  const afloatOver = (height: number): number => Math.max(level, height + ROWBOAT.draft);
  const surfaceAt = (spot: HullSpot): number => afloatOver(heightAt(spotOf(hull, spot)));
  const middle = surfaceAt([0, 0]);
  const near = 1 - clamp((hull.radius - middle) / leans.until, 0, 1);
  const leanOver = (toward: number, away: number, apart: number): number => (near === 0 ? 0 : near * clamp(Math.atan2(toward - away, apart), -leans.most, leans.most));
  const lean = {
    pitch: leanOver(surfaceAt([0, leans.ahead]), surfaceAt([0, -leans.ahead]), 2 * leans.ahead),
    roll: leanOver(surfaceAt([leans.aside, 0]), surfaceAt([-leans.aside, 0]), 2 * leans.aside),
  };
  const isPassable = (height: number): boolean => height < hull.radius + climbsOver;
  const under = probes.map((probe) => ({ probe, height: heightAt(spotOf(hull, probe)) }));
  const beneath = under.map(({ probe: [x, z], height }) => ({ height, rest: afloatOver(height) - lean.roll * x - lean.pitch * z }));
  const bowTip = add(scale(hull.up, hull.radius), scale(hull.bow, ROWBOAT.bow));
  const ahead = looksAhead.map((seconds) => heightAt(normalize(add(bowTip, scale(hull.velocity, seconds)))));
  const isMoving = length(hull.velocity) > SAILING.underWayFrom;
  const floor = Math.max(middle, ...beneath.filter(({ height }) => isPassable(height)).map(({ rest }) => rest), ...(isMoving ? ahead.filter(isPassable).map(afloatOver) : []));
  const isOpenWater = under.every(({ height }) => height < level - ROWBOAT.draft);
  const at = scale(hull.up, hull.radius);
  return { ground, floor, water: isOpenWater ? level : null, lean, updraft: ridgeLift(at, wind, hull.radius - middle, ground) * SAILING.rides, isRoofed: () => hasRoof(hull, probes, groundAt) };
}

export function carriedByAir(water: Carried, { share, isGrounded }: Aloft, radius: number, up: Vec3, wind: Vec3): Carried {
  const speed = length(wind);
  const blows = isGrounded || speed === 0 ? 0 : (SAILING.drifts * share * Math.min(speed, SAILING.strongestWind)) / speed;
  const level = add(wind, scale(up, -dot(wind, up)));
  return { radius, runs: add(scale(water.runs, 1 - share), scale(level, blows)), turns: water.turns * (1 - share) };
}

export const wayFromHeight = ({ climb, share }: Aloft): number => clamp(-climb * SAILING.way.perClimb, -SAILING.way.most, SAILING.way.most) * share;

function goalOf({ goal }: Aloft, { climbs, isManned }: SailAsk, above: number, isRoofed: boolean): SailGoal {
  if (!isManned) return 'settle';
  if (climbs > 0) return 'free';
  return goal === 'rise' && (climbs < 0 || isRoofed || above >= SAILING.risesTo) ? 'free' : goal;
}

function wantedClimb(goal: SailGoal, { climbs }: SailAsk, updraft: number): number {
  if (goal === 'settle') return -SAILING.settles;
  if (goal === 'rise') return SAILING.climbs;
  return climbs * SAILING.climbs + (climbs < 0 ? 0 : updraft);
}

export function thrustOf({ goal, climb, isGrounded }: Aloft): number {
  const { hovers, climbs, settles } = SAILING.thrust;
  if (isGrounded) return 0;
  const holds = goal === 'settle' ? settles : hovers;
  return clamp(holds + (climbs * climb) / SAILING.climbs, settles, 1);
}

export interface Sailed {
  readonly aloft: Aloft | null;
  readonly radius: number;
}

export function stepAloft(aloft: Aloft, radius: number, around: AirBeneath, ask: SailAsk, seconds: number): Sailed {
  const { over, slowsBy, gentlest, lifts, highest, slowsUnderSky, eases, leavesWaterOver, touches } = SAILING;
  const { floor, water, lean, updraft } = around;
  const above = radius - floor;
  const mayRise = aloft.goal === 'rise' || ask.climbs > 0 || updraft > 0;
  const isRoofed = mayRise && ask.isManned && around.isRoofed();
  const goal = goalOf(aloft, ask, above, isRoofed);
  const comesDown = goal === 'settle' || (goal === 'free' && ask.climbs < 0);
  const mayTouch = water !== null && comesDown;
  const hovers = water !== null ? over.water : over.land;
  const lowest = floor + (mayTouch || !ask.isManned ? 0 : hovers);
  const most = isRoofed ? 0 : Math.max(0, (highest - above) * slowsUnderSky);
  const falls = Math.max(0, radius - lowest) * slowsBy + gentlest;
  const free = clamp(wantedClimb(goal, ask, updraft), -falls, most);
  const wanted = goal !== 'rise' && radius < lowest ? Math.max(free, Math.min(lifts.most, (lowest - radius) * lifts.perMetre)) : free;
  const climb = Math.max(aloft.climb + (wanted - aloft.climb) * (1 - Math.exp(-eases * seconds)), -falls);
  const moved = radius + climb * seconds;
  const next = Math.max(moved, Math.min(floor, moved + lifts.quickest * seconds));
  if (mayTouch && next - water < touches) return { aloft: null, radius: water };
  const inTheAir = water === null ? 1 : smoothstep(0, leavesWaterOver, next - water);
  const share = clamp(inTheAir, aloft.share - seconds, aloft.share + seconds);
  return { aloft: { goal, climb: next > moved ? Math.max(0, climb) : climb, share, above: next - floor, lean, isOverWater: water !== null, isGrounded: !ask.isManned && water === null && next - floor < touches * 2 }, radius: next };
}
