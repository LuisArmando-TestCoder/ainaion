/** @central The one place the simulated world advances. `step` fixes the order: walker, turning and posture, shield, ragdoll, wind, effort and breath, footprints, creatures, sounds. `carry` moves all of it through a portal. */
import { SIDES, type BodyPose, type Side } from '../body/anatomy.ts';
import { CALM, lungFill, stepBreath, type BreathState } from '../body/breath.ts';
import { RESTED, stepEffort, type Demand, type EffortState } from '../body/effort.ts';
import { heldSteady } from '../body/joint-speeds.ts';
import { add, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { faceSpotOf, type FaceSpot } from '../world/cube-sphere.ts';
import { groundUnder, type Planet } from '../world/planet.ts';
import type { DugVolume } from '../world/dug-volume.ts';
import { radiusOnSanctuary, type Standing } from '../world/sanctuary-site.ts';
import { radiusOnTrunk, type Forest } from '../world/forest.ts';
import { FIRST_HOME, sunDirection, localClock } from '../world/sky.ts';
import { PLANET, TERRAIN } from '../world/terrain-params.ts';
import type { Creature } from '../life/creature.ts';
import type { Sound } from '../life/hearing.ts';
import { createPopulation } from '../life/population.ts';
import { DUNE_SKINK } from '../life/species.ts';
import { createFootprintField, dragOf, plantOf, type FootDrag, type FootprintField } from './footprints.ts';
import { createMonster, risingAt, stepMonster, type Monster } from '../life/monster.ts';
import { throughDoor } from './monster-door.ts';
import { footfallsBetween } from '../life/footfalls.ts';
import { limbsInWater, type LimbInWater } from './limbs-in-water.ts';
import { nearestWater, noiseAt, type Noise } from './noises.ts';
import type { Trodden } from './trodden.ts';
import { createRippleField, type RippleField } from './ripples.ts';
import { createLeanFilter, desiredLean } from './body-lean.ts';
import { worldTarget } from './posture.ts';
import { createRagdoll, liftedClearOfGround, stepRagdoll, type Impact } from './ragdoll.ts';
import { createTurnState, steered, stepTurning } from './turning.ts';
import { aloft, createWalker, footingAround, PACES, stepWalker, swimming, WALK_SPEED, type Ground, type WalkerIntent, type WalkerState } from './walker.ts';
import { groundKindAt } from '../world/ground-kind.ts';
import type { Rocks } from '../world/rocks.ts';
import { createWindField, type WindField } from './wind.ts';
import { carriedPose, carriedRagdoll, carriedTurn, carriedWalker } from './gateway.ts';
import type { Passage } from '../world/portal.ts';
import { stormAt, stormWindAt } from '../world/tree-storm.ts';
import { gaitWeight } from '../anim/gait.ts';
import { idleMotion } from '../anim/idle.ts';
import { shieldedPose, stepShield, UNSHIELDED, type ShieldState } from '../anim/shield.ts';

export interface Simulation {
  readonly ground: Ground;
  readonly footprints: FootprintField;
  readonly footDrags: () => readonly FootDrag[];
  readonly ripples: RippleField;
  readonly wind: WindField;
  readonly shield: () => ShieldState;
  readonly step: (intent: WalkerIntent, seconds: number, demands?: readonly Demand[]) => void;
  readonly ride: (at: Vec3, forward: Vec3, seconds: number) => void;
  readonly teleport: (direction: Vec3, heading?: Vec3) => void;
  readonly carry: (passage: Passage) => void;
  readonly skip: (seconds: number) => void;
  readonly walker: () => WalkerState;
  readonly body: () => BodyPose;
  readonly headTurn: () => number;
  readonly plantedFeet: () => readonly Side[];
  readonly impacts: () => readonly Impact[];
  readonly noises: () => readonly Noise[];
  readonly limbsInWater: () => readonly LimbInWater[];
  readonly nearestWater: () => Vec3 | null;
  readonly effort: () => EffortState;
  readonly breath: () => BreathState;
  readonly chestSwell: () => number;
  readonly seconds: () => number;
  readonly sun: () => Vec3;
  readonly creatures: () => readonly Creature[];
  readonly monster: () => Monster;
  readonly befriend: (at: Vec3) => void;
}

const QUIETEST_STEP = 0.4;
const POSE_PACE_CHANGE = 22;
const HERD_SEED = 1;
const MONSTER_SEED = 3;
const WIND_SEED = 5;

function footstepSound(position: Vec3, speed: number): Sound {
  return { position, loudness: QUIETEST_STEP + (1 - QUIETEST_STEP) * Math.min(1, Math.abs(speed) / WALK_SPEED) };
}

const CHEST_SWELL = { resting: 0.004, labouring: 0.007 } as const;
const EXERTION = { paceCurve: 1.3, climbing: 3, joltSpeed: 4, gentlestJolt: 1.2, swimming: 0.45 } as const;

const STROKE_SPLASH = 0.4;
const strokesOf = (walker: WalkerState): number => Math.floor(walker.phase * 2);

export function movementDemands(walker: WalkerState): readonly Demand[] {
  const pace = Math.abs(walker.speed) / (WALK_SPEED * PACES.sprint);
  const climb = Math.max(0, walker.slope * Math.sign(walker.speed)) * Math.min(1, Math.abs(walker.speed) / WALK_SPEED);
  return [
    { source: 'pace', level: Math.min(1, pace) ** EXERTION.paceCurve },
    { source: 'climb', level: EXERTION.climbing * climb },
    { source: 'swim', level: EXERTION.swimming * walker.swim },
  ];
}

function joltOf(impacts: readonly Impact[]): number {
  const hardest = Math.max(0, ...impacts.map((impact) => impact.speed));
  return hardest < EXERTION.gentlestJolt ? 0 : Math.min(1, hardest / EXERTION.joltSpeed);
}

const PATTER_STRENGTH = 0.35;
const WATER_SEARCH_SECONDS = 0.5;
const UNTRODDEN: Pick<Trodden, 'pressAt'> = { pressAt: () => 0 };
const UNDUG: Pick<DugVolume, 'floorUnder'> = { floorUnder: (_, groundRadius) => groundRadius };
const UNROCKY: Pick<Rocks, 'topAt'> = { topAt: () => -Infinity };
const UNWOODED: Pick<Forest, 'treeAt'> = { treeAt: () => undefined };

export function planetGround(planet: Planet, standing: () => readonly Standing[] = () => [], dug: Pick<DugVolume, 'floorUnder'> = UNDUG, forest: Pick<Forest, 'treeAt'> = UNWOODED, trodden: Pick<Trodden, 'pressAt'> = UNTRODDEN, rocks: Pick<Rocks, 'topAt'> = UNROCKY): Ground {
  const beneathRocks = (direction: Vec3, spot: FaceSpot): number => {
    let radius = dug.floorUnder(direction, groundUnder(planet, direction, spot).radius + trodden.pressAt(direction));
    for (const each of standing()) radius = radiusOnSanctuary(each, direction, radius);
    return radius;
  };
  const beneathTreesAt = (direction: Vec3, spot: FaceSpot): number => Math.max(beneathRocks(direction, spot), rocks.topAt(direction, spot));
  return {
    under: (direction) => {
      const spot = faceSpotOf(direction);
      return { radius: radiusOnTrunk(forest, direction, beneathTreesAt(direction, spot), spot) };
    },
    beneathTrees: (direction) => ({ radius: beneathTreesAt(direction, faceSpotOf(direction)) }),
    looseAt: trodden.pressAt,
    sea: PLANET.radius + TERRAIN.seaLevel,
    kindAt: (direction) => {
      const spot = faceSpotOf(direction);
      return rocks.topAt(direction, spot) > beneathRocks(direction, spot) ? 'rock' : groundKindAt(planet, direction);
    },
  };
}

const NO_STORM: Vec3 = [Infinity, Infinity, Infinity];

export function createSimulation(ground: Ground, start: Vec3 = FIRST_HOME, heading: Vec3 = sunDirection(0), stormHeart: Vec3 = NO_STORM): Simulation {
  const footprints = createFootprintField();
  const ripples = createRippleField();
  let walker = createWalker(start, heading, ground);
  let target = worldTarget(walker, ground);
  let turning = createTurnState(target, walker, ground);
  let headTurn = 0;
  let ragdoll = createRagdoll(target);
  let shown: BodyPose = ragdoll.pose;
  let shownBefore: BodyPose = shown;
  let impacts: readonly Impact[] = [];
  let noises: readonly Noise[] = [];
  let wetLimbs: readonly LimbInWater[] = [];
  let water: Vec3 | null = null;
  let sinceWaterSearch = Infinity;
  let shield = UNSHIELDED;
  let effort = RESTED;
  let breath = CALM;
  const lean = createLeanFilter();
  const terrain = { under: ground.under, waterRadius: PLANET.radius + TERRAIN.seaLevel };
  const waters = { ground, waterRadius: terrain.waterRadius };
  const herd = createPopulation(DUNE_SKINK, HERD_SEED, walker.position, terrain);
  let monster = createMonster(walker.position, terrain, MONSTER_SEED);
  const wind = createWindField((direction) => Math.max((ground.beneathTrees ?? ground.under)(direction).radius, ground.sea ?? 0), start, WIND_SEED, (position) => stormWindAt(stormHeart, position));
  let isFriend = false;
  let elapsed = 0;
  let posedSpeed = walker.speed;
  const posed = (): WalkerState => ({ ...walker, speed: posedSpeed });
  return {
    ground,
    footprints,
    ripples,
    wind,
    shield: () => shield,
    step: (intent, seconds, demands = []) => {
      const strokesBefore = strokesOf(walker);
      const storm = stormAt(stormHeart, walker.position);
      const headwind = -storm.share * dot(storm.outward, walker.forward);
      const result = stepWalker(walker, steered({ ...intent, headwind }, turning, walker), seconds, ground, ground.sea);
      const leaning = lean.step(desiredLean(walker, result.state, seconds, headwind), seconds);
      walker = result.state;
      posedSpeed += Math.max(-POSE_PACE_CHANGE * seconds, Math.min(POSE_PACE_CHANGE * seconds, walker.speed - posedSpeed));
      const footing = footingAround(ground, walker);
      const turned = stepTurning(turning, worldTarget(posed(), footing, leaning, elapsed + seconds), walker, seconds, footing);
      const gust = wind.at(walker.position);
      shield = stepShield(shield, gust, turned.pose, !swimming(walker), seconds, storm.share > 0);
      const nextTarget = shieldedPose(turned.pose, shield, gust);
      turning = turned.state;
      headTurn = turned.headTurn + idleMotion(elapsed + seconds).headYaw * (1 - gaitWeight(walker.speed));
      const offTheGround = aloft(walker) || walker.feat !== 'none';
      const body = stepRagdoll(ragdoll, target, nextTarget, seconds, ground, offTheGround);
      target = nextTarget;
      ragdoll = body.state;
      [shownBefore, shown] = [shown, liftedClearOfGround(heldSteady(shownBefore, shown, ragdoll.pose, seconds), ground)];
      wetLimbs = limbsInWater(shownBefore, shown, seconds, waters);
      impacts = body.impacts;
      elapsed += seconds;
      wind.step({ position: walker.position, velocity: scale(walker.forward, walker.speed) }, seconds);
      effort = stepEffort(effort, [...movementDemands(walker), ...demands], seconds);
      breath = stepBreath(breath, effort.exertion, joltOf(impacts), seconds);
      const plants = turned.landed.map((side) => plantOf(shown, side, footing));
      plants.forEach((plant) => footprints.add(plant, elapsed));
      const steps = plants.map((plant) => footstepSound(plant.position, walker.speed));
      const herdBefore = herd.creatures();
      herd.step({ seconds: elapsed, stranger: walker, sounds: steps, clockAt: (position) => localClock(position, elapsed) }, seconds, terrain);
      monster = stepMonster(monster, { stranger: walker.position, terrain, isFriend, through: throughDoor }, seconds);
      noises = [
        ...steps.map((step) => noiseAt('footstep', step.position, step.loudness, true, waters)),
        ...(swimming(walker) && strokesOf(walker) !== strokesBefore ? [noiseAt('stroke', walker.position, STROKE_SPLASH, true, waters)] : []),
        ...impacts.map((impact) => noiseAt('knock', impact.position, impact.speed / EXERTION.joltSpeed, true, waters)),
        ...footfallsBetween(herdBefore, herd.creatures()).map((foot) => noiseAt('patter', foot, PATTER_STRENGTH, false, waters)),
      ];
      noises.filter((heard) => heard.wet).forEach((heard) => ripples.add(scale(normalize(heard.position), waters.waterRadius), elapsed, heard.strength));
      sinceWaterSearch += seconds;
      if (sinceWaterSearch >= WATER_SEARCH_SECONDS) {
        water = nearestWater(walker.position, walker.forward, waters);
        sinceWaterSearch = 0;
      }
    },
    ride: (at, forward, seconds) => {
      const moved = sub(at, walker.position);
      walker = { ...walker, position: at, forward: normalize(tangentPart(forward, normalize(at))), speed: 0, fallSpeed: 0, grounded: false, swim: 0, wading: 0 };
      shown = Object.fromEntries(Object.entries(shown).map(([joint, place]) => [joint, add(place, moved)])) as unknown as BodyPose;
      shownBefore = shown;
      [impacts, noises, wetLimbs] = [[], [], limbsInWater(shown, shown, seconds, waters)];
      elapsed += seconds;
      wind.step({ position: at, velocity: scale(moved, 1 / seconds) }, seconds);
      effort = stepEffort(effort, [], seconds);
      breath = stepBreath(breath, effort.exertion, 0, seconds);
      herd.step({ seconds: elapsed, stranger: walker, sounds: [], clockAt: (position) => localClock(position, elapsed) }, seconds, terrain);
      monster = stepMonster(monster, { stranger: at, terrain, isFriend, through: throughDoor }, seconds);
    },
    teleport: (direction, heading = walker.forward) => {
      walker = createWalker(normalize(direction), heading, ground);
      posedSpeed = walker.speed;
      target = worldTarget(walker, ground);
      turning = createTurnState(target, walker, ground);
      ragdoll = createRagdoll(target);
      [shownBefore, shown] = [ragdoll.pose, ragdoll.pose];
    },
    carry: (passage) => {
      walker = carriedWalker(walker, passage);
      target = carriedPose(target, passage);
      turning = carriedTurn(turning, passage);
      ragdoll = carriedRagdoll(ragdoll, passage);
      [shownBefore, shown] = [carriedPose(shownBefore, passage), carriedPose(shown, passage)];
      sinceWaterSearch = Infinity;
    },
    skip: (seconds) => {
      elapsed += Math.max(0, seconds);
    },
    walker: () => walker,
    footDrags: () => SIDES.map((side) => dragOf(shown, side, footingAround(ground, walker))),
    body: () => shown,
    headTurn: () => headTurn,
    plantedFeet: () => SIDES.filter((side) => turning.feet[side].mode === 'held'),
    impacts: () => impacts,
    noises: () => noises,
    limbsInWater: () => wetLimbs,
    nearestWater: () => water,
    effort: () => effort,
    breath: () => breath,
    chestSwell: () => lungFill(breath) * (CHEST_SWELL.resting + CHEST_SWELL.labouring * breath.depth),
    seconds: () => elapsed,
    sun: () => sunDirection(elapsed),
    creatures: herd.creatures,
    monster: () => monster,
    befriend: (at) => {
      isFriend = true;
      monster = risingAt(monster, at, walker.position);
    },
  };
}
