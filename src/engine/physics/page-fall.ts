/** @central One loose page on its way from the sky to the ground. The air carries it as a thin plate (thin-plate.ts), so it rocks and glides down like a leaf; the shared rigid bodies meet it with whatever it lands on, so it slides down a slope as far as the ground there lets it: far on snow, hardly on grass. In a meadow it lies on the blades and not under them, so it is never hidden. On water it stays on top and drifts along. `fallThatLandsOn` tries the fall out beforehand in the same air and moves its beginning aside, so the page comes down where it should without being steered. Near the ground the wind dies away, so a page that lies is not blown off. PAGE_FALL holds the measures. */
import { turnToBasis } from '../math/quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, anyPerpendicular, cross, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { BOOK } from '../world/cave/cave-book.ts';
import type { GroundKind, GroundMix } from '../world/ground-kind.ts';
import type { FloatingWater } from './floating.ts';
import { ball, type BodyPlan, type Land, type RigidMotion } from './rigid/index.ts';
import { MATTERS, type RigidLayer } from './rigid-bodies.ts';
import { landOfFloor } from './rigid-land.ts';
import { heldByAir, type Plate } from './thin-plate.ts';
import { gravityOf, type Ground } from './walker.ts';

export const PAGE_FALL = {
  gramsPerSquareMetre: 100,
  begins: { speed: 0.8, tilts: [0.5, 0.95] },
  breeze: { share: 0.15, most: 0.5, calmUnder: 0.2, fullOver: 2.5 },
  bead: 0.012,
  tries: { longest: 20, each: 1 / 60 },
  afloat: { within: 0.08, joins: 2.5, friction: 0.02 },
  nearGround: 1.2,
  bladesHold: 0.42,
  roomFrom: 0.3,
  givesWay: { within: 0.75, tallest: 2.4, hurries: 6 },
} as const;

export const GRIPS_PAPER = { sand: 0.58, grass: 0.62, gravel: 0.55, rock: 0.48, snow: 0.2, wood: 0.38 } as const satisfies Record<GroundKind, number>;

const PAGE: Plate = { wide: 2 * BOOK.page.wide, tall: BOOK.page.tall, kilograms: (2 * BOOK.page.wide * BOOK.page.tall * PAGE_FALL.gramsPerSquareMetre) / 1000 };
const SIDES = [-1, 0, 1] as const;
const BEADS = SIDES.flatMap((x) => SIDES.map((y) => ball([(x * PAGE.wide) / 2, (y * PAGE.tall) / 2, 0], PAGE_FALL.bead)));

export type WindAt = (position: Vec3) => Vec3;

export interface PageBed {
  readonly level: number;
  readonly water: FloatingWater | undefined;
  readonly cushion: number;
  readonly friction: number;
}

export interface PageAir {
  readonly ground: Ground;
  readonly windAt: WindAt;
}

export interface AroundPage extends PageAir {
  readonly being: Vec3;
}

export const pagePlan = (motion: RigidMotion, land: Land): BodyPlan<RigidLayer> => ({ ...motion, motion: 'dynamic', layer: 'debris', matter: MATTERS.paper, parts: BEADS, kilograms: PAGE.kilograms, land });

const waterOver = (ground: Ground, at: Vec3, floor: number): FloatingWater | undefined => {
  const flowing = ground.flowAt?.(at);
  if (flowing && flowing.radius > floor) return flowing;
  return ground.sea !== undefined && ground.sea > floor ? { radius: ground.sea, runs: [0, 0, 0] } : undefined;
};

const grownOver = (mix: GroundMix): number => (mix.grass ?? 0) * PAGE_FALL.bladesHold;

const gripOn = (mix: GroundMix): number => {
  const shares = Object.entries(mix) as [GroundKind, number][];
  const whole = shares.reduce((sum, [, share]) => sum + share, 0);
  return whole > 0 ? shares.reduce((sum, [kind, share]) => sum + GRIPS_PAPER[kind] * share, 0) / whole : MATTERS.paper.friction;
};

export function bedUnder(ground: Ground, at: Vec3): PageBed {
  const up = normalize(at);
  const { radius } = ground.under(up);
  const water = waterOver(ground, at, radius);
  if (water) return { level: water.radius, water, cushion: 0, friction: PAGE_FALL.afloat.friction };
  const mix = length(at) - radius < PAGE_FALL.nearGround ? (ground.mixAt?.(up) ?? {}) : {};
  const cushion = grownOver(mix);
  return { level: radius + cushion, water, cushion, friction: gripOn(mix) };
}

export function landForPage(ground: () => Ground, bed: () => PageBed): Land {
  const { isFar, meets } = landOfFloor((at) => Math.max(ground().under(normalize(at)).radius + bed().cushion, bed().water?.radius ?? -Infinity));
  return {
    isFar,
    meets: (...asked) => {
      const met = meets(...asked);
      return met && { ...met, friction: bed().friction };
    },
  };
}

const roomUnder = (over: number): number => smoothstep(2 * PAGE_FALL.bead, PAGE_FALL.roomFrom, over);

function breezeAt(windAt: WindAt, at: Vec3, over: number): Vec3 {
  const { share, most, calmUnder, fullOver } = PAGE_FALL.breeze;
  const felt = smoothstep(calmUnder, fullOver, over);
  if (felt === 0) return [0, 0, 0];
  const wind = scale(windAt(at), share);
  return scale(wind, felt * Math.min(1, most / Math.max(length(wind), 1e-6)));
}

function givingWay({ at, velocity }: RigidMotion, being: Vec3): Vec3 {
  const { within, tallest, hurries } = PAGE_FALL.givesWay;
  const up = normalize(being);
  const away = tangentPart(sub(at, being), up);
  const [metres, over] = [length(away), dot(sub(at, being), up)];
  if (metres >= within || over < PAGE_FALL.bead * 4 || over > tallest) return velocity;
  const outward = metres > 1e-3 ? scale(away, 1 / metres) : normalize(anyPerpendicular(up));
  return add(velocity, scale(outward, Math.max(0, (within - metres) * hurries - dot(velocity, outward))));
}

export const isAfloat = (at: Vec3, { water, level }: PageBed): boolean => water !== undefined && length(at) - level < PAGE_FALL.afloat.within;

function borneByWater(velocity: Vec3, at: Vec3, bed: PageBed, seconds: number): Vec3 {
  if (!bed.water || !isAfloat(at, bed)) return velocity;
  return add(velocity, scale(tangentPart(sub(bed.water.runs, velocity), normalize(at)), 1 - Math.exp(-PAGE_FALL.afloat.joins * seconds)));
}

export function pushedByAir(motion: RigidMotion, { ground, windAt, being }: AroundPage, bed: PageBed, seconds: number): RigidMotion {
  const { at } = motion;
  const pull = scale(normalize(at), -gravityOf(ground, at));
  const over = length(at) - bed.level;
  const carried = heldByAir(PAGE, motion, { wind: breezeAt(windAt, at, over), pull, room: roomUnder(over) }, seconds);
  const beforePull = sub(borneByWater(carried.velocity, at, bed, seconds), scale(pull, seconds));
  return { ...motion, velocity: givingWay({ ...motion, velocity: beforePull }, being), spin: carried.spin };
}

function fallFrom(at: Vec3, chance: () => number): RigidMotion {
  const { speed, tilts: [least, most] } = PAGE_FALL.begins;
  const up = normalize(at);
  const leaning = rotateAround(normalize(anyPerpendicular(up)), up, 2 * Math.PI * chance());
  const tilted = (way: Vec3, tilt: number): Vec3 => rotateAround(way, leaning, tilt);
  const top = rotateAround(normalize(anyPerpendicular(up)), up, 2 * Math.PI * chance());
  const tilt = least + (most - least) * chance();
  return { at, turn: turnToBasis(tilted(cross(top, up), tilt), tilted(top, tilt), tilted(up, tilt)), velocity: scale(up, -speed), spin: [0, 0, 0] };
}

function landsAt(start: RigidMotion, floor: number, { ground, windAt }: PageAir): Vec3 {
  const { longest, each } = PAGE_FALL.tries;
  const up = normalize(start.at);
  const pull = scale(up, -gravityOf(ground, start.at));
  const wind = windAt(start.at);
  let motion = start;
  for (let spent = 0; spent < longest && length(motion.at) > floor; spent += each) motion = heldByAir(PAGE, motion, { wind: breezeAt(() => wind, start.at, length(motion.at) - floor), pull, room: 1 }, each);
  return motion.at;
}

export function fallThatLandsOn(spot: { readonly ground: Vec3; readonly from: Vec3 }, air: PageAir, chance: () => number): RigidMotion {
  const start = fallFrom(spot.from, chance);
  const missed = tangentPart(sub(landsAt(start, length(spot.ground), air), spot.ground), normalize(spot.ground));
  return { ...start, at: sub(start.at, missed) };
}
