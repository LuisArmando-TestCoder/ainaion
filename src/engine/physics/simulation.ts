/** @central The one place the simulated world advances. `step` fixes the order: walker, turning and posture, shield, ragdoll, or in a boat the oars, hull and rower in their place, or in the air the glider and its flyer or the being that falls free, or on a great being the climb, or knocked over the limp body and its way back up, then wind, effort and breath, footprints, creatures, sounds. `carry` moves all of it through a portal. */
import { createFooting } from '../mappings/collision/index.ts';
import { floorUnder, withRoomUnderfoot } from './surface.ts';
import { weightAt } from '../gravity/pull.ts';
import { airDensityAt } from '../world/air.ts';
import { planetMass } from '../world/masses.ts';
import { SIDES, type BodyPose, type Side } from '../body/anatomy.ts';
import { CALM, lungFill, stepBreath, type BreathState } from '../body/breath.ts';
import { RESTED, stepEffort, type Demand, type EffortState } from '../body/effort.ts';
import { bentWithinRange, enforceLimits, enforceWithTurningHips, withHandsKept } from '../body/joint-limits.ts';
import { heldSteady } from '../body/joint-speeds.ts';
import { withArmsOf } from '../body/arm-joints.ts';
import { blendedHands, EASY_HANDS, openedHands, type HandsPose } from '../body/hands.ts';
import { createHandsInRange } from '../body/hands-in-range.ts';
import { blendedBodily, withWristsMoved } from '../body/pose-blend.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { faceSpotOf, type FaceSpot } from '../world/cube-sphere.ts';
import { groundUnder, type Planet, seaRadiusOf } from '../world/planet.ts';
import type { DugVolume } from '../world/dug-volume.ts';
import { radiusOnSanctuary, type Standing } from '../world/sanctuary-site.ts';
import { isOnTrunk, radiusOnTrunk, type Forest } from '../world/forest.ts';
import type { Pose } from '../math/pose.ts';
import type { Restore } from '../math/restore.ts';
import { createPlanetTurn, type PlanetTurn } from '../world/planet-turn.ts';
import { FIRST_HOME, sunDirection, localClock, type LocalClock } from '../world/sky.ts';
import type { Creature } from '../life/creature.ts';
import type { Sound } from '../life/hearing.ts';
import { createPopulation, type Population } from '../life/population.ts';
import { createStillness, type Stillness } from '../life/stillness.ts';
import { DUNE_SKINK } from '../life/species.ts';
import { createFootprintField, dragOf, plantOf, type FootDrag, type FootprintField } from './footprints.ts';
import { createMonster, type DoorSpot, type Form, type Guest, type Legs, lulled, risingAt, stepMonster, turnedInto, type Monster } from '../life/monster.ts';
import { doorAt, throughDoor } from './monster-door.ts';
import { footfallsBetween } from '../life/footfalls.ts';
import { alightMotion, isDown, isRollingOver, isLandingCutShort, loadIn } from './landing.ts';
import { BOARD_NOZZLE, createThrust, THRUST, type Strike, type Thrust } from './thrust.ts';
import { LIMB_IN_WATER, type Stir, STIRRED_WATER } from './stirred-water.ts';
import { standingWaterOn, waterLevelAt } from './water-over.ts';
import { createTouchdowns, type Struck, type Touchdown } from './touchdowns.ts';
import { centreOf, isPushingOff, isStoppedLanding, isStoppedToSpring, landingLoad } from './leaping.ts';
import { limbsInWater, type LimbInWater } from './limbs-in-water.ts';
import { nearestWater, noiseAt, waterDepthOver, type Noise, type Waters } from './noises.ts';
import type { Trodden } from './trodden.ts';
import { createRippleField, type RippleField } from './ripples.ts';
import { type Berth, type Boating, NO_ROWING, type Blade } from './boating.ts';
import { type Company, createRigidBodies } from './rigid-bodies.ts';
import { createLedBodies } from './led-bodies.ts';
import { standingBody } from './standing-body.ts';
import type { Timbers } from './timbers.ts';
import type { Caverns } from './caverns.ts';
import { createBalancing, type Balancing } from './balancing.ts';
import { type Bracing, createBracing } from './bracing.ts';
import { keptOffWalls } from './body-room.ts';
import { createBrushing } from './brushing.ts';
import { createDodging, type Dodging } from './dodging.ts';
import { createFending } from './fending.ts';
import { createDescending, type Descending } from './descending.ts';
import { stepDiary } from '../math/step-diary.ts';
import { createFeltMemory } from './felt-again.ts';
import { createNearness } from './nearness.ts';
import { createRailHands } from './rail-hands.ts';
import { createTouching, type Touching } from './touching.ts';
import { createPressing, type Pressing } from './pressing.ts';
import { createYielding, type Yielding } from './yielding.ts';
import { createGliding, type Gliding } from './gliding.ts';
import { type Boarding, createBoarding } from './boarding.ts';
import { createCarrying } from './carrying.ts';
import { HOVER, NO_RIDER_ASK, type RiderAsk } from './hover-ride.ts';
import { keptTogether, type OnItsCarrier } from './on-its-carrier.ts';
import { type BookCarrying, type BookFound, createBookCarrying } from './book-carrying.ts';
import type { Way } from './page-turning.ts';
import { createHandling, type Handling, type Handy } from './handling.ts';
import { createRises, type Rise } from './rises.ts';
import { heldOutside, isInside } from './entering.ts';
import { type Climbing, createClimbing, NO_CLIMB_ASK } from './climbing/climbing.ts';
import { CLIMBING } from './climbing/plan.ts';
import { stoneToClimb } from './climbing/stone.ts';
import { createFalling, type Falling, NO_FALL_ASK } from './falling.ts';
import { createSeating, type Seating, SEATING } from './seating.ts';
import { STARBOARD } from './rowboat.ts';
import { createLeanFilter, desiredLean } from './body-lean.ts';
import { isCutShort, PARKOUR } from './parkour.ts';
import { slidingHeadTurn, worldTarget } from './posture.ts';
import { aboveTheStep, carriedRide, feetClearOfSteps, levelRide, rideOverSteps, type StepRide } from './step-ride.ts';
import { createRagdoll, liftedClearOfGround, stepRagdoll, type Impact, type RagdollState } from './ragdoll.ts';
import { GAZE } from './gazing.ts';
import { createStumbling, type Stumbling } from './stumbling.ts';
import type { Blow } from './heavy-things.ts';
import { createSprawling, type Sprawling } from './sprawling.ts';
import { createTurnState, steered, stepTurning, type TurnState } from './turning.ts';
import { aloft, createWalker, footingAround, gravityOf, headingToward, isEdgeInReach, PACES, stepWalker, swimming, WALK_SPEED, type Ground, type StandingWood, type WalkerIntent, type WalkerState } from './walker.ts';
import { groundMixAt, PURE } from '../world/ground-kind.ts';
import { staysOnFloor } from './way-round.ts';
import type { Rocks } from '../world/rocks.ts';
import { OPEN_AIR } from '../world/shelter.ts';
import { HANG } from './hanging.ts';
import { besideWalls, limbsOutOfWalls, roomAround } from './walls.ts';
import { createWindField, type WindField } from './wind.ts';
import { carriedPose, carriedRagdoll, carriedTurn, carriedWalker } from './gateway.ts';
import { type Passage, standsBetween } from '../world/portal.ts';
import { stormAt, stormWindAt } from '../world/tree-storm.ts';
import { isAtEase } from '../anim/dodging.ts';
import { gaitWeight } from '../anim/gait.ts';
import { handsInMotion, HANDS_IN_MOTION } from '../anim/hands.ts';
import { handsAlighting } from '../anim/landings.ts';
import type { Reached } from '../anim/reaching.ts';
import { RELAXED, stepJointSprings, type JointSprings } from '../anim/joint-springs.ts';
import { idleMotion } from '../anim/idle.ts';
import { shieldedPose, stepShield, UNSHIELDED, type ShieldState } from '../anim/shield.ts';

export interface Self {
  readonly walker: WalkerState;
  readonly posedSpeed: number;
  readonly target: BodyPose;
  readonly turning: TurnState;
  readonly ragdoll: RagdollState;
  readonly shownBefore: BodyPose;
  readonly shown: BodyPose;
  readonly hands: HandsPose;
  readonly riding: StepRide;
  readonly springs: JointSprings;
}

export interface Shared {
  readonly wind: WindField;
  readonly ripples: RippleField;
}

export interface Simulation {
  readonly ground: Ground;
  readonly groundUnder: (standing: () => Vec3) => Ground;
  readonly footprints: FootprintField;
  readonly isOnFoot: () => boolean;
  readonly footDrags: () => readonly FootDrag[];
  readonly ripples: RippleField;
  readonly wind: WindField;
  readonly shield: () => ShieldState;
  readonly step: (intent: WalkerIntent, seconds: number, demands?: readonly Demand[]) => void;
  readonly ride: (at: Vec3, forward: Vec3, seconds: number, isElsewhere?: boolean) => void;
  readonly teleport: (direction: Vec3, heading?: Vec3) => void;
  readonly carry: (passage: Passage) => void;
  readonly borneBy: () => Vec3 | undefined;
  readonly self: () => Self;
  readonly embody: (self: Self) => void;
  readonly showAs: (seen: Pick<Self, 'walker' | 'shown' | 'hands'>) => void;
  readonly skip: (seconds: number) => void;
  readonly keep: () => Restore;
  readonly walker: () => WalkerState;
  readonly body: () => BodyPose;
  readonly hands: () => HandsPose;
  readonly headTurn: () => number;
  readonly plantedFeet: () => readonly Side[];
  readonly overSteps: () => number;
  readonly impacts: () => readonly Impact[];
  readonly noises: () => readonly Noise[];
  readonly touchdowns: () => readonly Touchdown[];
  readonly strikes: () => readonly Strike[];
  readonly besideOthers: (boards: readonly OthersBoard[]) => void;
  readonly limbsInWater: () => readonly LimbInWater[];
  readonly nearestWater: () => Vec3 | null;
  readonly effort: () => EffortState;
  readonly breath: () => BreathState;
  readonly chestSwell: () => number;
  readonly seconds: () => number;
  readonly sun: () => Vec3;
  readonly clockAt: (position: Vec3) => LocalClock;
  readonly creatures: () => readonly Creature[];
  readonly awakeCreatures: () => readonly Creature[];
  readonly monster: () => Monster;
  readonly befriend: (at: Vec3) => void;
  readonly seenFrom: (eye: Vec3) => void;
  readonly looksToward: (direction: Vec3 | null) => void;
  readonly raiseHost: (at: Vec3, guest: () => Guest | undefined) => void;
  readonly lullMonster: () => void;
  readonly turnMonster: (form: Form) => void;
  readonly resumeMonster: (form: Form) => void;
  readonly lendLegs: (legs: Legs) => void;
  readonly isAboard: () => boolean;
  readonly isBoarding: () => boolean;
  readonly stepAboard: () => boolean;
  readonly sailing: Pick<Boating, 'isAloft' | 'mayRise'>;
  readonly gliding: Pick<Gliding, 'isCarried' | 'stage' | 'isFlying' | 'carried' | 'flight' | 'placed' | 'pack' | 'rods' | 'give'>;
  readonly stumbling: Pick<Stumbling, 'share' | 'isStaggering'>;
  readonly falling: Pick<Falling, 'isFalling' | 'now' | 'flow'>;
  readonly accompany: (company: Company) => void;
  readonly pressing: Pick<Pressing, 'press' | 'pressed'>;
  readonly sprawling: Pick<Sprawling, 'meet' | 'strike' | 'isSprawling' | 'now'>;
  readonly nearGlider: () => boolean;
  readonly book: Pick<BookCarrying, 'isCarried' | 'stage' | 'carried' | 'hangs' | 'sheet' | 'placed' | 'pack' | 'rods' | 'give' | 'gather' | 'hasBook' | 'chapters' | 'translated' | 'hasLeaves'>;
  readonly takeBook: (found: BookFound) => boolean;
  readonly turnBook: () => boolean;
  readonly turnReading: () => boolean;
  readonly turnPage: (way: Way) => boolean;
  readonly seating: Pick<Seating, 'isSeated' | 'share' | 'faces'>;
  readonly climbing: Pick<Climbing, 'meet' | 'isClimbing' | 'now' | 'grip' | 'isLoose' | 'letGo' | 'limbs'>;
  readonly nearHold: () => 'beast' | 'stone' | null;
  readonly mount: (being: string) => boolean;
  readonly stillness: Pick<Stillness, 'now'>;
  readonly handling: Pick<Handling, 'isCarrying' | 'hasDrink' | 'rows' | 'lying' | 'moved' | 'place'>;
  readonly atHand: () => AtHand | null;
  readonly tendAtHand: () => boolean;
  readonly turnWings: () => boolean;
  readonly turnStaff: () => boolean;
  readonly boarding: Pick<Boarding, 'isCarried' | 'stage' | 'carried' | 'isRiding' | 'isShown' | 'now' | 'placed' | 'pack' | 'rods' | 'give'>;
  readonly turnRide: () => boolean;
  readonly turnBoard: () => boolean;
}

export type AtHand = Omit<Handy, 'does'> & { readonly does: Handy['does'] | 'sit' | 'lie' };

const NO_SAILING: Simulation['sailing'] = { isAloft: () => false, mayRise: () => false };
const QUIETEST_STEP = 0.4;
const POSE_PACE_CHANGE = 22;
const SIP_STRENGTH = 0.4;
const dryNoise = (noise: Noise): Noise => ({ ...noise, wet: false, waterDepth: -1 });
const ringNoise = ({ at, deep, strength }: Rise): Noise => ({ kind: 'drip', position: at, strength, wet: true, waterDepth: deep, own: false, ground: 'sand' });
const HERD_SEED = 1;
const NOBODY: Population = { step: () => undefined, creatures: () => [], awake: () => [], keep: () => () => undefined };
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

export function planetGround(planet: Planet, standing: () => readonly Standing[] = () => [], dug: Pick<DugVolume, 'floorUnder'> = UNDUG, forest: Pick<Forest, 'treeAt'> = UNWOODED, trodden: Pick<Trodden, 'pressAt'> = UNTRODDEN, rocks: Pick<Rocks, 'topAt'> = UNROCKY, flesh?: Pick<StandingWood, 'holds' | 'carries' | 'freeAt'>, stones?: Pick<Rocks, 'feltAt' | 'hullAt' | 'holds' | 'bears' | 'near' | 'layAhead'>): Ground {
  const mass = planetMass(planet.recipe);
  const beneathRocks = (direction: Vec3, spot: FaceSpot): number => {
    let radius = dug.floorUnder(direction, groundUnder(planet, direction, spot).radius + trodden.pressAt(direction));
    for (const each of standing()) radius = radiusOnSanctuary(each, direction, radius);
    return radius;
  };
  const besideStones = (direction: Vec3, spot: FaceSpot): number => Math.max(beneathRocks(direction, spot), rocks.topAt(direction, spot));
  const stoneTopAt = (direction: Vec3, spot: FaceSpot): number => Math.max(rocks.topAt(direction, spot), stones?.feltAt(direction, spot) ?? -Infinity);
  const beneathTreesAt = (direction: Vec3, spot: FaceSpot): number => Math.max(beneathRocks(direction, spot), stoneTopAt(direction, spot));
  return {
    under: (direction) => {
      const spot = faceSpotOf(direction);
      return { radius: radiusOnTrunk(forest, direction, beneathTreesAt(direction, spot), spot) };
    },
    ...(flesh?.freeAt && { freeAt: flesh.freeAt }),
    ...(flesh && { wood: { isPost: (direction: Vec3) => isOnTrunk(forest, direction), ...flesh } }),
    beneathTrees: (direction) => ({ radius: beneathTreesAt(direction, faceSpotOf(direction)) }),
    ...(stones && { stones: { topAt: stones.feltAt, besideAt: (direction: Vec3) => besideStones(direction, faceSpotOf(direction)), holds: stones.holds, bears: stones.bears, near: stones.near, layAhead: stones.layAhead, ...createFooting(stones.hullAt) } }),
    looseAt: trodden.pressAt,
    sea: seaRadiusOf(planet),
    radius: planet.recipe.shape.radius,
    pullAt: (position) => weightAt(mass, length(position)),
    airAt: (position) => airDensityAt(mass, mass.radius, length(position)),
    mixAt: (direction) => {
      const spot = faceSpotOf(direction);
      return stoneTopAt(direction, spot) > beneathRocks(direction, spot) ? PURE.rock : groundMixAt(planet, direction);
    },
  };
}

export function carriedSelf(self: Self, passage: Passage): Self {
  return {
    walker: carriedWalker(self.walker, passage),
    posedSpeed: self.posedSpeed,
    target: carriedPose(self.target, passage),
    turning: carriedTurn(self.turning, passage),
    ragdoll: carriedRagdoll(self.ragdoll, passage),
    shownBefore: carriedPose(self.shownBefore, passage),
    shown: carriedPose(self.shown, passage),
    hands: self.hands,
    riding: carriedRide(self.riding, self.walker, passage),
    springs: self.springs,
  };
}

export const WAKE = { everyMetres: 0.45, from: 0.3, full: 2.2, everySeconds: 0.5, swayFull: 0.35, swayFrom: 0.05, surgeSways: 0.13 } as const;
const DIP_RIPPLE = 1.1;

function bladesAsLimbs(blades: readonly Blade[], before: readonly Blade[], feet: readonly LimbInWater[], seconds: number, waters: Waters): readonly LimbInWater[] {
  const oars = blades.map((blade, index): LimbInWater => {
    const was = before[index] ?? blade;
    const waterDepth = Math.max(0, waterDepthOver(blade.at, waters));
    const [isWet, wasWet] = [blade.isWet && waterDepth > 0, was.isWet && waterDepthOver(was.at, waters) > 0];
    const crossing = isWet === wasWet ? null : isWet ? 'in' : 'out';
    return { limb: blade.side === STARBOARD ? 'handR' : 'handL', position: scale(normalize(blade.at), Math.max(length(blade.at), waters.waterRadius)), under: isWet ? blade.under : 0, waterDepth, speed: distanceBetween(blade.at, was.at) / seconds, crossing };
  });
  return [...feet.map((foot) => ({ ...foot, under: 0, waterDepth: 0, crossing: null })), ...oars];
}

export const COMING_ALONGSIDE = { pace: 0.8, backsUp: 0.45, slowsWithin: 0.7, calmly: { closeEnough: 0.09, squareTo: 0.16, slowest: 0.15 }, leaping: { closeEnough: 0.2, squareTo: 0.9, slowest: Infinity, pace: 1.9, joinsIn: 0.24 }, heldUp: 0.2, waits: 0.25, gains: 0.005, turnGain: 4, quickestTurn: 2.2, longest: 10, farthestStart: 0.45, joinsIn: 0.7, handsClear: 0.64, partsIn: 1.1 } as const;

const GLIDER_JOINS = { takingOff: 0.55, landing: 0.4 } as const;
const BOARD_JOINS = { mounting: 0.45, catching: 0.7, landing: 0.35, steppingOff: 0.45 } as const;
const BOARD_BAIL = { speed: 0.5, kilograms: 30, trips: 0.8 } as const;
export interface OthersBoard extends Pick<Pose, 'at' | 'turn'> {
  readonly seat: number;
}

const OWN_BOARD = 'own board';
const BOARD_RING = { strength: 0.9, everyStrike: 3, outrunFrom: 0.8, outrunAt: 4 } as const;
const BOARD_PUSH = { driven: 1, gliding: 0.35 } as const;
const KNOCKS_FROM = 2;
const KNOCKS_FULLY = 10;
const UPRIGHT_ENOUGH = 0.35;
const FALL_JOINS = { lettingGo: 1.1, landing: 0.3, leapingOff: 0.7 } as const;
const SPRAWL_JOINS = { afoot: 0.3, aloft: 1 } as const;
const NO_ASK = { bank: 0, pitch: 0 } as const;

interface Joining {
  readonly from: BodyPose;
  readonly hands: HandsPose;
  readonly spent: number;
  readonly within: number;
  readonly movesWith?: Vec3;
  readonly keepsPlace?: boolean;
  readonly clearsHands?: boolean;
}

interface Moved {
  readonly pose: BodyPose;
  readonly hands: HandsPose;
  readonly landed: readonly Side[];
  readonly footing: Ground;
  readonly demands: readonly Demand[];
  readonly splashes: readonly Noise[];
  readonly struck?: Struck | null;
}

const DRIP_RING = 0.65;
const IN_CURRENT = { from: 0.25, full: 1.6, everySeconds: 0.5, strength: 1.8 } as const;
const NO_STORM: Vec3 = [Infinity, Infinity, Infinity];

export function createSimulation(land: Ground, start: Vec3 = FIRST_HOME, heading: Vec3 = sunDirection(0), stormHeart: Vec3 = NO_STORM, boating?: Boating, timbers?: Timbers, gliding: Gliding = createGliding(null), caverns?: Caverns, seating: Seating = createSeating(() => []), planetTurn: PlanetTurn = createPlanetTurn(), dodging: Dodging = createDodging(), book: BookCarrying = createBookCarrying(), balancing: Balancing = createBalancing(), bracing: Bracing = createBracing(), touching: Touching = createTouching([...(boating ? [boating.hands] : []), createRailHands(), createFending(), bracing, createBrushing()]), yielding: Yielding = createYielding(), falling: Falling = createFalling(), stumbling: Stumbling = createStumbling(), descending: Descending = createDescending(), shared?: Shared, sprawling: Sprawling = createSprawling(), handling: Handling = createHandling([]), boarding: Boarding = createBoarding(), thrust: Thrust = createThrust()): Simulation {
  const carrying = createCarrying([{ name: 'book', ...book }, { name: 'staff', ...gliding }, { name: 'board', ...boarding }]);
  const rigid = createRigidBodies();
  const companies: Company[] = [];
  const ownBody = createLedBodies();
  sprawling.enter(rigid);
  boarding.enter(rigid);
  [boating, timbers].forEach((source) => {
    if (!source) return;
    source.enter(rigid);
    sprawling.meet(source.heavies);
  });
  let standsAt = start;
  const open = withRoomUnderfoot(land, () => standsAt);
  const bare = boating?.withHulls(open) ?? open;
  const solidGround = caverns?.withCaves(bare) ?? bare;
  const decked = timbers?.withDecks(bare) ?? bare;
  const ashore = timbers?.withDecks(open) ?? open;
  const ground = handling.withThings(caverns?.withCaves(decked) ?? decked);
  const groundUnder = (standing: () => Vec3): Ground => {
    const roomy = withRoomUnderfoot(land, standing);
    const own = timbers?.withDecksUnder(roomy, standing) ?? roomy;
    return caverns?.withCaves(own, standing) ?? own;
  };
  let borneBy: Vec3 | undefined;
  caverns?.attend(start);
  const footprints = createFootprintField();
  const ripples = shared?.ripples ?? createRippleField();
  const touchdowns = createTouchdowns();
  let walker = createWalker(start, heading, ground);
  let target = worldTarget(walker, ground);
  let turning = createTurnState(target, walker, ground);
  let riding = levelRide;
  let springs = RELAXED;
  let headTurn = 0;
  let looksToward: Vec3 | null = null;
  let ragdoll = createRagdoll(target);
  let shown: BodyPose = ragdoll.pose;
  let shownBefore: BodyPose = shown;
  let steady: BodyPose = shown;
  let steadyBefore: BodyPose = shown;
  let impacts: readonly Impact[] = [];
  let noises: readonly Noise[] = [];
  let wetLimbs: readonly LimbInWater[] = [];
  let water: Vec3 | null = null;
  let sinceWaterSearch = Infinity;
  let shield = UNSHIELDED;
  let effort = RESTED;
  let breath = CALM;
  const lean = createLeanFilter();
  const terrain = { under: (boating?.withHulls(land) ?? land).under, waterRadius: land.sea ?? -Infinity };
  const waters: Waters = {
    ground,
    get waterRadius() {
      return ground.sea ?? terrain.waterRadius;
    },
  };
  const herd: Population = shared ? NOBODY : createPopulation(DUNE_SKINK, HERD_SEED, walker.position, terrain);
  const stillness = createStillness();
  const rises = createRises(standingWaterOn(ground));
  let monster = createMonster(walker.position, terrain, MONSTER_SEED);
  const shelter = land.shelter ?? OPEN_AIR;
  const wind = shared?.wind ?? createWindField((direction) => Math.max(floorUnder(ground, direction), ground.sea ?? 0), start, WIND_SEED, (position) => stormWindAt(stormHeart, position), shelter, land.radius);
  let isFriend = false;
  let guest: (() => Guest | undefined) | undefined;
  let legs: Legs | undefined;
  let eye: Vec3 | undefined;
  const hidesBeing = (spot: DoorSpot): boolean => eye !== undefined && standsBetween(doorAt(spot), eye, walker.position);
  const stepCompany = (stranger: Vec3, seconds: number): void => {
    if (!shared) monster = stepMonster(monster, { stranger, terrain, halls: caverns?.halls, isFriend, guest: guest?.(), hides: hidesBeing, through: throughDoor, legs }, seconds);
  };
  const blow: WindField['step'] = (mover, seconds) => {
    if (!shared) wind.step(mover, seconds);
  };
  let isOnFoot = true;
  const pressing = createPressing();
  let elapsed = 0;
  const clockAt = (position: Vec3): LocalClock => localClock(position, planetTurn.sunSeconds(elapsed));
  let posedSpeed = walker.speed;
  let pushesAt = 0;
  const self = (): Self => ({ walker, posedSpeed, target, turning, ragdoll, shownBefore, shown, hands, riding, springs });
  const embody = (other: Self): void => {
    ({ walker, posedSpeed, target, turning, ragdoll, shownBefore, shown, hands, riding, springs } = other);
    [steadyBefore, steady] = [shownBefore, shown];
    sinceWaterSearch = Infinity;
  };
  const posed = (): WalkerState => ({ ...walker, speed: posedSpeed });
  let hands: HandsPose = EASY_HANDS;
  let untouched: Reached = { pose: shown, hands };
  let joining: Joining | null = null;
  let comingAlongside: number | null = null;
  let goesFor: 'boat' | 'glider' | 'seat' | 'thing' = 'boat';
  let hasStoodStill = false;
  let isHeldUp = false;
  let approach = { nearest: Infinity, since: 0, backs: false };
  let opensOnceUpright = false;
  let blades: readonly Blade[] = [];
  let sinceWake = 0;
  let goesBackOn = false;
  let sinceSwell = 0;
  let swayed = 0;
  const stand = (next: WalkerState): void => {
    walker = next;
    posedSpeed = walker.speed;
    target = worldTarget(walker, ground);
    turning = createTurnState(target, walker, ground);
    ragdoll = createRagdoll(target);
    riding = levelRide;
    springs = RELAXED;
  };
  const joined = (pose: BodyPose, held: HandsPose, seconds: number): Pick<Moved, 'pose' | 'hands'> => {
    if (!joining) return { pose, hands: held };
    const spent = joining.spent + seconds;
    const { hands: before, within, movesWith, clearsHands } = joining;
    const carried = movesWith && sub(walker.position, movesWith);
    const from = carried ? (Object.fromEntries(Object.entries(joining.from).map(([joint, at]) => [joint, add(at, carried)])) as unknown as BodyPose) : joining.from;
    const share = Math.min(1, spent / within);
    joining = share < 1 ? { ...joining, spent } : null;
    const eased = share * share * (3 - 2 * share);
    const arc = Math.sin(Math.PI * eased);
    const between = { ...blendedBodily(from, pose, eased) };
    enforceWithTurningHips(between);
    if (!clearsHands) return { pose: between, hands: blendedHands(before, held, eased) };
    return { pose: withWristsMoved(between, scale(normalize(pose.pelvis), arc * COMING_ALONGSIDE.handsClear)), hands: openedHands(blendedHands(before, held, eased), arc) };
  };
  const alongside = (seconds: number): Pick<WalkerIntent, 'forward' | 'turn' | 'comesClose'> => {
    const berth: Berth | null = goesFor === 'seat' ? seating.berth(walker) : goesFor === 'thing' ? handling.berth(walker) : goesFor === 'glider' ? gliding.berth() : (boating?.berth(walker) ?? null);
    comingAlongside = berth === null ? null : comingAlongside! + seconds;
    if (berth === null) return { forward: 0, turn: 0 };
    if (goesFor === 'boat' && !berth.leaps) walker = { ...walker, drift: boating!.hold(walker, seconds) };
    const away = scale(sub(berth.spot, normalize(walker.position)), Number.isFinite(waters.waterRadius) ? waters.waterRadius : length(walker.position));
    const metres = length(away);
    const backs = berth.backs === true;
    approach = berth.passes || backs !== approach.backs || metres < approach.nearest - COMING_ALONGSIDE.gains ? { nearest: metres, since: 0, backs } : { ...approach, since: approach.since + seconds };
    const isNear = metres < COMING_ALONGSIDE.heldUp;
    isHeldUp = goesFor === 'thing' ? isHeldUp || (walker.blocked && isNear) : goesFor === 'seat' && isNear && approach.since > COMING_ALONGSIDE.waits;
    const { closeEnough, squareTo, slowest } = berth.leaps ? COMING_ALONGSIDE.leaping : COMING_ALONGSIDE.calmly;
    const isClose = !berth.passes && (isHeldUp || metres < closeEnough);
    const wanted = isClose || berth.backs ? berth.facing : normalize(away);
    const error = headingToward(walker, wanted);
    const isLate = comingAlongside! > COMING_ALONGSIDE.longest;
    if ((isClose && Math.abs(error) < squareTo && Math.abs(walker.speed) < slowest) || (isLate && goesFor !== 'thing' && metres < COMING_ALONGSIDE.farthestStart)) {
      comingAlongside = null;
      if (goesFor === 'seat' || goesFor === 'thing') {
        if (goesFor === 'seat') seating.sit(walker);
        else handling.begin();
        joining = { from: shown, hands, spent: 0, within: SEATING.joinsIn, movesWith: walker.position };
        [steadyBefore, steady] = [shownBefore, shown];
        letGoOfWalls();
        return { forward: 0, turn: 0 };
      }
      if (goesFor === 'glider') {
        gliding.take();
        return { forward: 0, turn: 0 };
      }
      boating!.board(walker, elapsed);
      joining = { from: shown, hands, spent: 0, within: berth.leaps ? COMING_ALONGSIDE.leaping.joinsIn : COMING_ALONGSIDE.joinsIn, clearsHands: !berth.leaps };
      return { forward: 0, turn: 0 };
    }
    if (isLate) comingAlongside = null;
    const turn = Math.max(-COMING_ALONGSIDE.quickestTurn, Math.min(COMING_ALONGSIDE.quickestTurn, error * COMING_ALONGSIDE.turnGain));
    const pace = berth.leaps ? COMING_ALONGSIDE.leaping.pace : COMING_ALONGSIDE.pace * (berth.passes ? 1 : Math.min(1, 0.25 + metres / COMING_ALONGSIDE.slowsWithin));
    if (berth.backs) return { forward: isClose ? 0 : Math.sign(dot(away, berth.facing)) * Math.min(pace, COMING_ALONGSIDE.backsUp), turn, comesClose: true };
    return { forward: isClose ? 0 : pace * Math.max(0, Math.cos(error)) ** 3, turn, comesClose: goesFor === 'thing' };
  };

  const asksToMove = (intent: WalkerIntent): boolean => {
    const moves = intent.forward !== 0 || intent.turn !== 0 || intent.jump === true;
    hasStoodStill ||= !moves;
    return moves && hasStoodStill;
  };

  const isOnTheBoard = (): boolean => boarding.isRiding();
  const handsInRange = createHandsInRange();
  const hasFreeHands = (): boolean => !sprawling.isSprawling() && !climbing.isClimbing() && boating?.isAboard() !== true && !gliding.isFlying() && gliding.stage() !== 'taking' && !handling.isTending() && !handling.isCarrying() && (comingAlongside === null || goesFor === 'seat');

  const letGoOfWalls = (): void => {
    touching.letGo();
    yielding.letGo();
    boating?.hands.letGo();
    descending.letGo();
  };

  const standsNowhere = (): void => {
    letGoOfWalls();
    stumbling.letGo();
  };

  const leansOnBoat = (pose: BodyPose, seconds: number): BodyPose => boating?.hands.hold(pose, walker, seconds) ?? pose;

  const proppedOn = (): readonly Vec3[] => (['handL', 'handR'] as const).flatMap((limb) => {
    const touch = touching.held(limb);
    return touch?.purpose === 'fend' || touch?.purpose === 'grip' ? [touch.at] : [];
  });

  const nearness = createNearness();
  const felt = createFeltMemory();
  const isReachingOut = (): boolean => goesFor === 'thing' && (comingAlongside !== null || handling.isTending());
  const canTouch = (): boolean => !isReachingOut() && !aloft(walker) && walker.feat === 'none' && walker.landing === null && !swimming(walker) && walker.slide === 0;

  let sinceRing = 0;
  const ringInCurrent = (seconds: number): void => {
    sinceRing += seconds;
    if (sinceRing < IN_CURRENT.everySeconds) return;
    const legs = wetLimbs.filter(({ under }) => under > 0);
    const leg = legs[Math.floor(elapsed / IN_CURRENT.everySeconds) % Math.max(1, legs.length)];
    const water = leg && ground.flowAt?.(leg.position);
    if (!water || length(water.runs) < IN_CURRENT.from) return;
    sinceRing = 0;
    ripples.add(scale(normalize(leg.position), water.radius), elapsed, IN_CURRENT.strength * Math.min(1, length(water.runs) / IN_CURRENT.full));
  };
  const underfoot = (): Ground => {
    const up = normalize(walker.position);
    return ground.under(up).radius > land.under(up).radius ? ground : ashore;
  };

  const attend = (being: WalkerState): void => {
    standsAt = being.position;
    ground.stones?.layAhead(being.position);
    timbers?.attend(being);
    caverns?.attend(being.position);
  };
  const keptOutside = (before: WalkerState, after: WalkerState): WalkerState => {
    if (after.ledge !== null || after.hold !== null) return after;
    const isShut = (at: Vec3): boolean => {
      attend({ ...after, position: at });
      return isInside((spot) => ground.under(normalize(spot)).radius, at, length(before.position));
    };
    const position = heldOutside(before.position, after.position, isShut);
    const stays = position === after.position || isShut(before.position) ? after : { ...after, position, speed: 0, blocked: true, ...(position === before.position ? { fallSpeed: 0 } : {}) };
    attend(stays);
    return stays;
  };

  const stumbled = (upright: WalkerState, seconds: number): WalkerState => {
    const wasStaggering = stumbling.isStaggering();
    const next = stumbling.carried(upright, shown, ground, seconds);
    if (stumbling.isStaggering()) {
      joining = null;
      posedSpeed = 0;
    } else if (wasStaggering) {
      posedSpeed = next.speed;
      turning = createTurnState(shown, next, ground);
    }
    return next;
  };

  const walk = (intent: WalkerIntent, seconds: number): Moved => {
    const cameFrom = walker;
    const strokesBefore = strokesOf(walker);
    if (comingAlongside !== null && goesFor !== 'glider' && asksToMove(intent)) comingAlongside = null;
    attend(walker);
    const storm = stormAt(stormHeart, walker.position);
    const stormHere = storm.share * (1 - shelter.shutAt(walker.position));
    const headwind = -stormHere * dot(storm.outward, walker.forward);
    const steering = comingAlongside === null ? ((joining && (!joining.movesWith || joining.keepsPlace)) || gliding.stage() === 'taking' ? { forward: 0, turn: 0 } : intent) : alongside(seconds);
    if (boating?.isAboard()) return row(boating, intent, seconds);
    const result = stepWalker(walker, steered({ ...stumbling.steers(steering, walker, shown, ground, seconds), headwind }, turning, walker), seconds, ground, ground.sea);
    const leaning = lean.step(desiredLean(walker, result.state, seconds, headwind, gravityOf(ground, walker.position)), seconds);
    if (walker.hold === null && result.state.hold !== null) {
      joining = { from: shown, hands, spent: 0, within: HANG.catchesFor, movesWith: walker.position };
      [steadyBefore, steady] = [shownBefore, shown];
    } else if (isCutShort(walker, result.state, seconds) || isLandingCutShort(walker.landing, result.state.landing) || isStoppedLanding(walker, result.state) || isStoppedToSpring(walker, result.state)) joining = { from: untouched.pose, hands: untouched.hands, spent: 0, within: PARKOUR.cutShort.rightsItselfIn, movesWith: walker.position };
    walker = timbers?.kept(result.state, bare) ?? result.state;
    walker = caverns?.kept?.(walker) ?? walker;
    const isAble = canTouch() && nearness.isNear(walker, underfoot(), seconds);
    felt.pass(seconds, walker.position);
    walker = isAble ? stepDiary.part('room', () => keptOffWalls(walker, felt.over(underfoot()), seconds, { presses: cameFrom.blocked && steering.forward > 0, isLed: comingAlongside !== null })) : walker;
    walker = stepDiary.part('room', () => yielding.keptClear(walker, { ground: felt.over(underfoot()), isAble }, seconds));
    walker = pressing.hold(walker, underfoot(), seconds);
    walker = stumbled(walker, seconds);
    walker = keptOutside(cameFrom, walker);
    pushesAt = steering.forward * WALK_SPEED;
    const edge = comingAlongside === null ? boating?.atEdge(walker, pushesAt, seconds) : undefined;
    walker = edge?.walker ?? walker;
    boating?.hands.reach((canTouch() && edge?.rim) || null);
    posedSpeed += Math.max(-POSE_PACE_CHANGE * seconds, Math.min(POSE_PACE_CHANGE * seconds, walker.speed - posedSpeed));
    const floor = comingAlongside === null || (goesFor !== 'seat' && goesFor !== 'thing') ? underfoot() : staysOnFloor(underfoot(), length(walker.position));
    const footing = footingAround(floor, walker);
    const room = roomAround(floor, walker);
    const mayLookRound = !aloft(walker) && walker.feat === 'none' && walker.landing === null && walker.hold === null && !swimming(walker) && walker.slide === 0 && book.stage() !== 'reading';
    springs = stepJointSprings(springs, landingLoad(walker.leap, seconds) + loadIn(walker.landing, seconds), seconds);
    const busy = { L: untouched.hands.L.held, R: untouched.hands.R.held };
    const carriage = descending.step(walker, { ground: footing, isAble: canTouch() && !stumbling.isStaggering(), busy }, seconds);
    const turned = stepDiary.part('feet', () => stepTurning(turning, worldTarget(posed(), footing, { ...leaning, carriage }, elapsed + seconds, springs), walker, seconds, footing, mayLookRound ? looksToward : null, carriage.turned));
    const gust = wind.at(walker.position);
    shield = stepShield(shield, gust, turned.pose, !swimming(walker), seconds, stormHere > 0);
    const shielded = stumbling.hold(shieldedPose(descending.hold(turned.pose, walker, busy), shield, gust), walker, seconds);
    turning = turned.state;
    const headAsks = turned.headTurn + idleMotion(elapsed + seconds).headYaw * (1 - gaitWeight(walker.speed)) - slidingHeadTurn(walker, ground);
    headTurn = Math.max(-GAZE.reaches.head, Math.min(GAZE.reaches.head, headAsks));
    const offTheGround = aloft(walker) || walker.feat !== 'none' || isDown(walker.landing);
    const planted = SIDES.filter((side) => turned.state.feet[side].mode === 'held');
    const isFooted = !stumbling.isStaggering() && !offTheGround && walker.hold === null && !swimming(walker) && walker.slide === 0 && !walker.blocked && !isPushingOff(walker.leap) && isAtEase(dodging.posture());
    const support = stepDiary.part('hands', () => bracing.stand(walker, { footing, isAble: canTouch(), carriage }, seconds));
    const nextTarget = stepDiary.part('feet', () => balancing.hold(shielded, walker, { ground: footing, borne: planted, isFooted, support }, seconds));
    const ridden = rideOverSteps(riding, nextTarget, walker, footing, planted, seconds);
    riding = ridden.ride;
    const touch = { ground: felt.over(floor), isAble: isAble || support !== null || boating?.hands.isReaching() === true };
    if (walker.hold) letGoOfWalls();
    const besides = walker.hold ? ridden.pose : limbsOutOfWalls(besideWalls(yielding.hold(leansOnBoat(dodging.hold(ridden.pose, walker, seconds), seconds), walker, { ...touch, propped: proppedOn() }, seconds), room), room);
    const reached = offTheGround ? besides : feetClearOfSteps(besides, footing, timbers?.holds);
    const bodyIs = isDown(walker.landing) ? (isRollingOver(walker.landing) ? 'rolling' : 'landing') : offTheGround ? 'aloft' : stumbling.isStaggering() ? 'stumbling' : 'afoot';
    const body = stepDiary.part('limbs', () => stepRagdoll(ragdoll, target, reached, seconds, room, bodyIs));
    target = reached;
    ragdoll = body.state;
    impacts = body.impacts;
    const isJoining = joining !== null && !joining.movesWith;
    const easy = handsInMotion(walker.speed, walker.swim);
    const wanted = walker.landing ? handsAlighting(alightMotion(walker.landing, walker.leap.landsIn, centreOf(walker.leap)), easy, normalize(walker.position)) : easy;
    const moving = blendedHands(untouched.hands, wanted, 1 - Math.exp(-(isDown(walker.landing) ? HANDS_IN_MOTION.landsPerSecond : HANDS_IN_MOTION.settlesPerSecond) * seconds));
    const isRighting = joining?.movesWith !== undefined;
    const coming = joined(ragdoll.pose, moving, seconds);
    [steadyBefore, steady] = [steady, heldSteady(steadyBefore, steady, coming.pose, seconds)];
    const clear = walker.hold || handling.isTending() || seating.isSeated() ? steady : limbsOutOfWalls(steady, isRighting ? roomAround(floor, { ...walker, blocked: false }) : room);
    const moved = liftedClearOfGround(offTheGround ? clear : feetClearOfSteps(clear, footing, timbers?.holds), room);
    const arrived = gliding.hold({ pose: moved, hands: coming.hands }, walker, seconds);
    if (gliding.isStowed() && falling.leavesGround(walker, arrived.pose, ground)) joining = { from: arrived.pose, hands: arrived.hands, spent: 0, within: FALL_JOINS.lettingGo, movesWith: falling.footing() };
    else if (gliding.leavesGround(walker, ground)) joining = { from: arrived.pose, hands: arrived.hands, spent: 0, within: GLIDER_JOINS.takingOff, movesWith: gliding.footing() };
    if (handling.isCarrying() && (swimming(walker) || walker.hold !== null || walker.ledge !== null)) handling.letGo();
    const carried = handling.hold(boarding.hold(book.hold(arrived, walker, seconds), walker, seconds), walker, seconds);
    untouched = carried;
    const touched = stepDiary.part('hands', () => touching.hold(carried, walker, { ...touch, isAtEase: touch.isAble || isReachingOut() || boating?.hands.isComingUp() === true }, seconds));
    balancing.armsAtWork([[turned.pose, shielded], [arrived.pose, carried.pose], [carried.pose, touched.pose]], seconds);
    const stroke = swimming(walker) && strokesOf(walker) !== strokesBefore ? [noiseAt('stroke', walker.position, STROKE_SPLASH, true, waters)] : [];
    return { ...touched, landed: isJoining ? [] : turned.landed, footing, demands: movementDemands(walker), splashes: stroke, struck: touchdowns.step(cameFrom, walker, carried.pose, footing, elapsed) };
  };

  const row = (boat: Boating, { oars = NO_ROWING, climbs = 0 }: WalkerIntent, seconds: number): Moved => {
    attend(walker);
    const ride = boat.ride(walker, oars, wind.at(walker.position), elapsed, seconds, climbs);
    walker = ride.walker;
    joining = joining && { ...joining, movesWith: joining.movesWith ?? walker.position };
    posedSpeed = walker.speed;
    shield = UNSHIELDED;
    headTurn = idleMotion(elapsed + seconds).headYaw;
    impacts = [];
    sinceWake += Math.abs(walker.speed) * seconds;
    if (!ride.isAloft && sinceWake > WAKE.everyMetres && Math.abs(walker.speed) > WAKE.from) {
      sinceWake = 0;
      const bow = normalize(add(walker.position, scale(walker.forward, Math.sign(walker.speed) * 1.5)));
      ripples.addFromHull('push', scale(bow, ride.radius), elapsed, Math.min(1.3, (Math.abs(walker.speed) / WAKE.full) ** 2));
    }
    sinceSwell += seconds;
    swayed = Math.max(swayed, ride.sway + Math.abs(walker.speed) * WAKE.surgeSways);
    if (sinceSwell > WAKE.everySeconds) {
      if (!ride.isAloft && swayed > WAKE.swayFrom) ripples.addFromHull('swell', scale(ride.middle, ride.radius), elapsed, Math.min(1, swayed / WAKE.swayFull));
      [sinceSwell, swayed] = [0, 0];
    }
    const dips = ride.dips.filter(({ at }) => waterDepthOver(at, waters) > 0);
    const splashes = dips.map((dip) => noiseAt('stroke', dip.at, STROKE_SPLASH * dip.force, true, waters));
    dips.forEach((dip) => ripples.add(dip.at, elapsed, DIP_RIPPLE * dip.force));
    wetLimbs = bladesAsLimbs(ride.blades, blades, wetLimbs.slice(0, 2), seconds, waters);
    blades = ride.blades;
    const arrived = joined(ride.pose, ride.hands, seconds);
    if (ride.hasLeft) {
      stand(ride.walker);
      joining = { from: arrived.pose, hands: arrived.hands, spent: 0, within: COMING_ALONGSIDE.partsIn, movesWith: walker.position, keepsPlace: true, clearsHands: true };
    }
    return { ...arrived, landed: [], footing: ground, demands: [{ source: 'oars', level: ride.effort }], splashes };
  };
  const glide = ({ flyer = NO_ASK, jump = false }: WalkerIntent, seconds: number): Moved => {
    attend(walker);
    const flown = gliding.fly(walker, jump ? { ...flyer, pitch: -1 } : flyer, wind.at(walker.position), ground, seconds);
    walker = flown.walker;
    posedSpeed = walker.speed;
    shield = UNSHIELDED;
    headTurn = 0;
    impacts = [];
    const coming = joined(flown.pose, flown.hands, seconds);
    const jointed = { ...coming.pose };
    if (joining) enforceLimits(jointed);
    const arrived = gliding.grasp({ pose: jointed, hands: coming.hands }, seconds);
    if (flown.hasLanded && boarding.waits()) {
      boarding.mount(walker, arrived.pose);
      joining = { from: arrived.pose, hands: arrived.hands, spent: 0, within: BOARD_JOINS.landing, movesWith: walker.position };
    } else if (flown.hasLanded) {
      stand(walker);
      joining = { from: arrived.pose, hands: arrived.hands, spent: 0, within: GLIDER_JOINS.landing, movesWith: walker.position };
    }
    return { ...arrived, landed: [], footing: ground, demands: [{ source: 'glider', level: flown.effort }], splashes: [] };
  };
  const stirredUp = ({ kind, at, strength }: Stir): Noise => noiseAt(kind === 'drop' ? 'drip' : 'stroke', at, strength * STROKE_SPLASH, true, waters);
  const throwsWater = (body: BodyPose, seconds: number): void => {
    const level = waterLevelAt(ground, walker.position);
    for (const joint of STIRRED_WATER.throws.limbs) {
      const isNear = Math.abs(length(body[joint]) - level) < STIRRED_WATER.throws.within;
      thrust.step({ source: joint, pose: { at: body[joint], turn: boarding.placed().turn }, nozzle: LIMB_IN_WATER, thrust: isNear ? 1 : 0, steer: 0, fastest: STIRRED_WATER.fullAt, share: STIRRED_WATER.throws.share }, ground, elapsed, seconds);
    }
  };
  const ride = ({ rider = NO_RIDER_ASK }: WalkerIntent, seconds: number): Moved => {
    attend(walker);
    const ridden = boarding.ride(walker, rider, ground, carrying.busy(), seconds);
    walker = ridden.walker;
    attend(walker);
    posedSpeed = walker.speed;
    shield = UNSHIELDED;
    headTurn = Math.max(-GAZE.reaches.head, Math.min(GAZE.reaches.head, ridden.looks));
    impacts = [];
    const coming = joined(ridden.pose, ridden.hands, seconds);
    const jointed = { ...coming.pose };
    if (joining) enforceWithTurningHips(jointed);
    const onTheDeck: WalkerState = { ...walker, speed: 0, grounded: true };
    const winged = gliding.hold({ pose: jointed, hands: coming.hands }, { ...walker, slide: 0 }, seconds);
    const arrived = book.hold(winged, onTheDeck, seconds);
    if (ridden.bailedFrom) goesBackOn = true;
    if (ridden.bailedFrom) sprawling.strike({ at: ridden.bailedFrom, way: scale(walker.forward, -1), ...BOARD_BAIL });
    else if (ridden.isLaunching && gliding.leavesGround({ ...walker, grounded: false }, ground)) {
      boarding.hang(arrived.pose);
      boarding.keepsForLanding();
      joining = { from: arrived.pose, hands: arrived.hands, spent: 0, within: GLIDER_JOINS.takingOff, movesWith: gliding.footing() };
    } else if (ridden.hasLeft) {
      stand(walker);
      joining = { from: arrived.pose, hands: arrived.hands, spent: 0, within: BOARD_JOINS.steppingOff, movesWith: walker.position };
    }
    if (!ridden.hasLeft && !ridden.aboard) thrustOf(rider, seconds);
    if (ridden.aboard && ridden.isOnWater) throwsWater(arrived.pose, seconds);
    return { ...arrived, landed: [], footing: ground, demands: [{ source: 'board', level: ridden.effort }], splashes: [...(ridden.struck > KNOCKS_FROM ? [noiseAt('knock', walker.position, Math.min(1, ridden.struck / KNOCKS_FULLY), true, waters)] : []), ...ridden.stirs.map(stirredUp)] };
  };
  let othersBoards: readonly OthersBoard[] = [];
  let othersWait = 0;
  let striking: ReadonlySet<number> = new Set();
  const thrustOthers = (seconds: number): void => {
    othersWait += seconds;
    if (othersWait < THRUST.beat / 2 - seconds / 2) return;
    const { nearest, within, shares, keeps } = THRUST.crowd;
    const metres = ({ at, seat }: OthersBoard): number => distanceBetween(at, walker.position) * (striking.has(seat) ? keeps : 1);
    const near = othersBoards.filter((board) => metres(board) < within).toSorted((a, b) => metres(a) - metres(b)).slice(0, nearest);
    striking = new Set(near.map(({ seat }) => seat));
    near.forEach(({ seat, ...pose }) => thrust.step({ source: `board ${seat}`, pose, nozzle: BOARD_NOZZLE, thrust: BOARD_PUSH.driven, steer: 0, fastest: HOVER.paces.top, share: shares / near.length }, ground, elapsed, othersWait));
    othersWait = 0;
  };
  const thrustOf = ({ throttle, surges, steer }: RiderAsk, seconds: number): void => {
    const now = boarding.now();
    if (!now || now.isAloft) return;
    const push = surges || now.surging > 0 || throttle > 0 ? BOARD_PUSH.driven : BOARD_PUSH.gliding;
    const strike = thrust.step({ source: OWN_BOARD, pose: boarding.placed(), nozzle: BOARD_NOZZLE, thrust: push, steer, fastest: HOVER.paces.top, velocity: now.velocity }, ground, elapsed, seconds);
    if (strike?.matter.water && strike.number % BOARD_RING.everyStrike === 0) ripples.add(strike.at, elapsed, BOARD_RING.strength * strike.matter.water * (1 - smoothstep(BOARD_RING.outrunFrom, BOARD_RING.outrunAt, now.speed)));
  };
  const leapOff = (boat: Boating): boolean => {
    const leapt = boat.leapOff(walker);
    if (!leapt) return false;
    stand(leapt);
    const isDiving = gliding.isStowed() && falling.dive(leapt, ground);
    joining = { from: shown, hands, spent: 0, within: FALL_JOINS.leapingOff, movesWith: isDiving ? falling.footing() : walker.position };
    return true;
  };
  const plunge = ({ faller = NO_FALL_ASK }: WalkerIntent, seconds: number): Moved => {
    attend(walker);
    const handles = opensOnceUpright || !gliding.isStowed();
    const fell = falling.fall(walker, { ...faller, stands: handles }, wind.at(walker.position), ground, seconds);
    walker = fell.walker;
    if (opensOnceUpright && (fell.hasArrived || walker.pitch < UPRIGHT_ENOUGH)) {
      opensOnceUpright = false;
      gliding.turnWings();
    }
    posedSpeed = walker.speed;
    shield = UNSHIELDED;
    headTurn = 0;
    impacts = [];
    const coming = joined(fell.pose, fell.hands, seconds);
    const jointed = { ...coming.pose };
    if (joining) enforceLimits(jointed);
    const held = gliding.hold({ pose: withArmsOf(heldSteady(steadyBefore, steady, jointed, seconds), jointed), hands: coming.hands }, walker, seconds);
    const opensWings = gliding.leavesGround(walker, ground);
    if (opensWings) {
      falling.abandon();
      joining = { from: held.pose, hands: held.hands, spent: 0, within: GLIDER_JOINS.takingOff, movesWith: gliding.footing() };
    } else if (fell.hasArrived) {
      stand(walker);
      joining = { from: held.pose, hands: held.hands, spent: 0, within: FALL_JOINS.landing, movesWith: walker.position };
    }
    return { ...held, landed: [], footing: ground, demands: [{ source: 'fall', level: fell.effort }], splashes: [] };
  };
  const sitAWhile = (intent: WalkerIntent, seconds: number): Moved => {
    if (asksToMove(intent)) seating.rise();
    timbers?.attend(walker);
    const rest = seating.rest(walker, ground, elapsed, seconds);
    walker = rest.walker;
    posedSpeed = 0;
    shield = UNSHIELDED;
    headTurn = idleMotion(elapsed + seconds).headYaw;
    impacts = [];
    const coming = joined(rest.pose, rest.hands, seconds);
    const arrived = handling.hold(boarding.hold(book.hold(gliding.hold(coming, walker, seconds, { seated: rest.share, laid: rest.laid, setsDown: rest.setsDown }), walker, seconds), walker, seconds), walker, seconds);
    if (rest.hasLeft) {
      stand(walker);
      joining = { from: arrived.pose, hands: arrived.hands, spent: 0, within: SEATING.partsIn, movesWith: walker.position };
    }
    return { ...arrived, landed: [], footing: ground, demands: [], splashes: [] };
  };
  const tendThings = (seconds: number): Moved => {
    timbers?.attend(walker);
    const tended = handling.tend(walker, seconds);
    walker = tended.walker;
    posedSpeed = 0;
    shield = UNSHIELDED;
    headTurn = 0;
    impacts = [];
    const coming = joined(tended.pose, tended.hands, seconds);
    const arrived = handling.hold(boarding.hold(book.hold(gliding.hold(coming, walker, seconds), walker, seconds), walker, seconds), walker, seconds);
    if (tended.hasLeft) {
      stand(walker);
      joining = { from: coming.pose, hands: coming.hands, spent: 0, within: SEATING.partsIn, movesWith: walker.position };
    }
    return { ...arrived, landed: [], footing: ground, demands: [], splashes: [] };
  };
  const climbing: Climbing = createClimbing(stoneToClimb(ground));
  climbing.enter(rigid);
  const clamber = ({ climber = { ...NO_CLIMB_ASK, view: walker.forward } }: WalkerIntent, seconds: number): Moved => {
    const climbed = climbing.climb(walker, climber, ground, elapsed + seconds, seconds, { before: shownBefore, shown });
    walker = climbed.walker;
    attend(walker);
    posedSpeed = 0;
    shield = UNSHIELDED;
    headTurn = 0;
    impacts = climbed.impacts;
    if (climbed.isLoose) joining = null;
    else if (climbed.hasJustTaken) {
      joining = { from: shown, hands, spent: 0, within: CLIMBING.joins.takes, movesWith: walker.position };
      [steadyBefore, steady] = [shownBefore, shown];
    }
    const coming = joined(climbed.pose, climbed.hands, seconds);
    const steadied = climbed.isLoose ? coming.pose : heldSteady(steadyBefore, steady, bentWithinRange(coming.pose), seconds);
    const held = gliding.hold({ pose: steadied, hands: coming.hands }, walker, seconds);
    const arrived = boarding.hold(book.hold(held, walker, seconds), walker, seconds);
    if (climbed.goesLimp) sprawling.letFall({ before: shown, shown: arrived.pose }, seconds);
    else if (climbed.hasLeft) {
      stand(walker);
      joining = { from: arrived.pose, hands: arrived.hands, spent: 0, within: CLIMBING.joins.leaves, movesWith: walker.position };
    }
    return { ...arrived, landed: [], footing: ground, demands: [{ source: 'climbing', level: climbed.effort }], splashes: [] };
  };
  let wasJumping = false;
  const sprawl = (intent: WalkerIntent, seconds: number): Moved => {
    attend(walker);
    const sprawled = sprawling.sprawl(walker, intent.forward !== 0 || intent.turn !== 0, ground, seconds);
    walker = sprawled.walker;
    posedSpeed = walker.speed;
    shield = UNSHIELDED;
    headTurn = 0;
    impacts = sprawled.impacts;
    const isRising = sprawling.now()?.stage === 'rising' || sprawled.hasEnded;
    const held = gliding.hold({ pose: isRising ? heldSteady(steadyBefore, steady, sprawled.pose, seconds) : sprawled.pose, hands: sprawled.hands }, walker, seconds);
    const arrived = boarding.hold(book.hold(held, walker, seconds), walker, seconds);
    if (sprawled.hasEnded) {
      stand(walker);
      joining = { from: arrived.pose, hands: arrived.hands, spent: 0, within: walker.grounded ? SPRAWL_JOINS.afoot : SPRAWL_JOINS.aloft, movesWith: walker.position };
    }
    if (sprawling.now()?.stage === 'limp' && climbing.grabs(walker, { before: shown, shown: arrived.pose }, intent.jump === true && !wasJumping, elapsed + seconds, seconds)) sprawling.abandon();
    return { ...arrived, landed: [], footing: ground, demands: [{ source: 'gettingUp', level: sprawled.effort }], splashes: [] };
  };
  const mayTakeHold = (): boolean => !isOnTheBoard() && !sprawling.isSprawling() && boating?.isAboard() !== true && !seating.isSeated() && gliding.stage() !== 'taking';
  const freeTheHands = (body: BodyPose): void => {
    comingAlongside = null;
    opensOnceUpright = false;
    if (gliding.isFlying()) gliding.abandon(body);
    falling.abandon();
    gliding.putAway();
    book.putAway();
    handling.letGo();
    boarding.hang(body);
    boarding.forget();
  };
  const knockedOver = (seconds: number): Blow | null => {
    const blow = sprawling.knockedOver({ walker, before: shownBefore, shown }, seconds);
    if (!blow) return null;
    climbing.abandon();
    seating.abandon();
    freeTheHands(shown);
    joining = null;
    return blow;
  };
  const reachForHold = (intent: WalkerIntent, body: BodyPose, seconds: number): void => {
    climbing.attend(walker, { jumps: intent.jump === true, isOnFoot }, elapsed + seconds, seconds);
    if (walker.ledge === null && walker.hold === null && mayTakeHold() && climbing.catches(walker, () => isEdgeInReach(walker, intent, ground))) freeTheHands(body);
  };
  const atHand = (): AtHand | null => {
    if (isOnTheBoard() || seating.isSeated() || handling.isTending() || sprawling.isSprawling() || climbing.isClimbing() || boating?.isAboard() || gliding.isFlying() || gliding.stage() === 'taking' || aloft(walker) || swimming(walker)) return null;
    const floor = underfoot();
    const [rest, thing] = [seating.inReach(walker, floor), handling.handy(walker)];
    const isBed = rest?.does === 'lie';
    if (thing && (!rest || thing.metres <= rest.metres || (handling.isCarrying() && !handling.hasDrink()))) return thing;
    return isBed && handling.isCarrying() ? null : rest;
  };
  const teleport = (direction: Vec3, heading: Vec3 = walker.forward): void => {
    opensOnceUpright = false;
    climbing.abandon();
    falling.abandon();
    sprawling.abandon();
    seating.abandon();
    handling.letGo();
    boating?.abandon();
    [joining, comingAlongside, hands] = [null, null, EASY_HANDS];
    standsNowhere();
    timbers?.expect(direction);
    caverns?.attend(direction);
    stand(createWalker(normalize(direction), heading, ground));
    timbers?.attend(walker);
    [shownBefore, shown] = [ragdoll.pose, ragdoll.pose];
    [steadyBefore, steady, untouched] = [shown, shown, { pose: shown, hands }];
    gliding.abandon(shown);
    book.hang(shown);
    boarding.recall();
    boarding.hang(shown);
    boarding.forget();
  };
  const withTheBeing: readonly OnItsCarrier[] = [gliding, book, boarding];
  const carry = (passage: Passage): void => {
    embody(carriedSelf(self(), passage));
    (caverns?.arrive ?? caverns?.attend)?.(walker.position);
    climbing.abandon();
    falling.carry(passage);
    sprawling.carry(passage);
    withTheBeing.forEach((thing) => thing.carry(passage));
    touching.carry(passage);
    stumbling.carry(passage);
    untouched = { ...untouched, pose: carriedPose(untouched.pose, passage) };
    joining = joining && { ...joining, from: carriedPose(joining.from, passage), ...(joining.movesWith && { movesWith: passage.point(joining.movesWith) }) };
  };
  const turnRide = (): boolean => {
    if (boarding.isRiding()) return boarding.stepOff();
    if (gliding.isFlying()) {
      boarding.keepsForLanding();
      return boarding.stage() !== 'none';
    }
    if (boating?.isAboard() === true || sprawling.isSprawling() || climbing.isClimbing() || seating.isSeated() || gliding.stage() === 'taking' || joining?.keepsPlace) return false;
    const isFalling = falling.isFalling();
    if (!boarding.mount(walker, shown, isFalling ? undefined : { hands, ground })) return false;
    falling.abandon();
    standsNowhere();
    [comingAlongside, opensOnceUpright] = [null, false];
    joining = boarding.isGettingOn() ? null : { from: shown, hands, spent: 0, within: isFalling ? BOARD_JOINS.catching : BOARD_JOINS.mounting, movesWith: walker.position };
    return true;
  };
  const backOnTheBoard = ({ rider }: WalkerIntent): void => {
    if (!goesBackOn || sprawling.isSprawling() || boarding.isRiding()) return;
    goesBackOn = boarding.stage() === 'away' && (rider?.throttle ?? 0) > 0;
    if (goesBackOn && isOnFoot && !joining && boarding.isBeside()) goesBackOn = !turnRide();
  };
  const rideTheFloor = (): void => {
    borneBy = caverns?.floorMoves?.(walker.position);
    const move = borneBy;
    if (move) carry({ point: (at) => add(at, move), direction: (way) => way });
  };

  return {
    ground,
    groundUnder,
    footprints,
    ripples,
    wind,
    shield: () => shield,
    step: (intent, seconds, demands = []) => {
      rideTheFloor();
      backOnTheBoard(intent);
      const isRowing = boating?.isAboard() === true;
      const knock = isRowing ? null : knockedOver(seconds);
      const isSprawling = !isRowing && sprawling.isSprawling();
      const isClimbing = !isRowing && climbing.isClimbing();
      const isRiding = !isRowing && !isClimbing && !isSprawling && boarding.isRiding();
      const isGliding = !isRowing && !isClimbing && !isRiding && gliding.isFlying();
      const isFalling = !isRowing && !isClimbing && !isRiding && !isGliding && falling.isFalling();
      const isSitting = !isRowing && !isClimbing && !isRiding && !isGliding && !isFalling && seating.isSeated();
      const isTending = !isRowing && !isSprawling && !isClimbing && !isRiding && !isGliding && !isFalling && !isSitting && handling.isTending();
      if (isRowing || isSprawling || isClimbing || isRiding || isGliding || isFalling) handling.letGo();
      isOnFoot = !isRowing && !isSprawling && !isClimbing && !isRiding && !isGliding && !isFalling && !isSitting && !isTending;
      const posed = stepDiary.part('moving', () => (isRowing ? row(boating, intent, seconds) : isSprawling ? sprawl(intent, seconds) : isClimbing ? clamber(intent, seconds) : isRiding ? ride(intent, seconds) : isGliding ? glide(intent, seconds) : isFalling ? plunge(intent, seconds) : isSitting ? sitAWhile(intent, seconds) : isTending ? tendThings(seconds) : walk(intent, seconds)));
      const moved = handsInRange.hold({ ...posed, pose: withHandsKept(posed.pose) }, seconds);
      wasJumping = intent.jump === true;
      if (!isOnFoot) standsNowhere();
      if (!isClimbing && !isSprawling && !isRiding) stepDiary.part('holds', () => reachForHold(intent, moved.pose, seconds));
      if (isRowing) gliding.abandon(moved.pose);
      if (isRowing || isGliding || isFalling) book.hang(moved.pose);
      if ((isRowing || isGliding || isFalling) && !isOnTheBoard()) boarding.hang(moved.pose);
      if (isRowing || isSitting || isClimbing) {
        boarding.recall();
        boarding.forget();
      }
      carrying.keepApart();
      if (isOnFoot && comingAlongside === null) boating?.nudge({ ...walker, speed: Math.max(walker.speed, pushesAt) });
      boating?.drift(elapsed, seconds, wind.at, walker.position);
      const cracks = timbers?.step(!isOnFoot ? null : { walker, body: moved.pose, bodyBefore: shown, steps: strokesOf(walker) }, bare, wind.at(walker.position), seconds) ?? [];
      const being = { at: walker.position, isLimp: sprawling.now()?.stage === 'limp' };
      companies.forEach((company) => company.act(being, seconds));
      ownBody.lead(rigid, isRowing || isSprawling || climbing.isLoose() ? [] : standingBody(moved.pose), seconds);
      const solids = stepDiary.part('things', () => rigid.step(solidGround, seconds));
      companies.forEach((company) => company.follow(solids));
      sprawling.follow(solids);
      climbing.follow(solids);
      stepDiary.part('board', () => boarding.drive({ at: walker.position, forward: walker.forward, isDown: sprawling.now()?.stage === 'limp' }, ground, seconds));
      const clatter = boating?.follow(solids, seconds) ?? [];
      const knocks = [...cracks, ...(timbers?.follow(solids) ?? [])];
      [shownBefore, shown] = [shown, moved.pose];
      hands = moved.hands;
      if (!isOnFoot) [steadyBefore, steady, untouched] = [shownBefore, shown, moved];
      if (!isRowing) wetLimbs = limbsInWater(shownBefore, shown, seconds, waters);
      ringInCurrent(seconds);
      elapsed += seconds;
      thrustOthers(seconds);
      blow({ position: walker.position, velocity: scale(walker.forward, walker.speed) }, seconds);
      effort = stepEffort(effort, [...moved.demands, ...demands], seconds);
      breath = stepBreath(breath, effort.exertion, joltOf(impacts), seconds);
      const plants = moved.landed.map((side) => plantOf(shown, side, moved.footing));
      [...plants, ...(moved.struck?.plants ?? [])].forEach((plant) => footprints.add(plant, elapsed));
      const steps = plants.map((plant) => footstepSound(plant.position, walker.speed));
      const herdBefore = herd.creatures();
      stepDiary.part('beasts', () => {
        stillness.step(isSitting && seating.share() === 1, seconds);
        herd.step({ seconds: elapsed, stranger: { ...walker, calm: stillness.now() }, sounds: steps, clockAt }, seconds, terrain);
        stepCompany(walker.position, seconds);
      });
      const rise = shared || caverns?.isBeneath() ? null : rises.step(walker, stillness.now(), seconds);
      noises = [
        ...(handling.hasSwallowed() ? [dryNoise(noiseAt('sip', shown.head, SIP_STRENGTH, true, waters))] : []),
        ...steps.map((step) => noiseAt('footstep', step.position, step.loudness, true, waters)),
        ...moved.splashes,
        ...(moved.struck?.touchdown ? [noiseAt('thud', moved.struck.touchdown.at, moved.struck.thud, true, waters)] : []),
        ...(knock ? [noiseAt('thud', knock.at, knock.speed / EXERTION.joltSpeed, true, waters)] : []),
        ...impacts.map((impact) => noiseAt('knock', impact.position, impact.speed / EXERTION.joltSpeed, true, waters)),
        ...knocks.map(({ at, strength }) => noiseAt('plank', at, strength, false, waters)),
        ...clatter.map(({ kind, at, strength }) => noiseAt(kind, at, strength, false, waters)),
        ...footfallsBetween(herdBefore, herd.creatures()).map((foot) => noiseAt('patter', foot, PATTER_STRENGTH, false, waters)),
      ];
      const drips = (caverns?.dripped(walker.position, seconds) ?? []).filter(({ strength }) => strength > 0);
      if (rise) ripples.add(rise.at, elapsed, rise.strength);
      drips.filter(({ waterDepth }) => waterDepth > 0).forEach(({ position, strength }) => ripples.add(position, elapsed, strength * DRIP_RING));
      noises.filter((heard) => heard.wet && !(isRowing && heard.own)).forEach((heard) => ripples.add(scale(normalize(heard.position), waters.waterRadius), elapsed, heard.strength));
      noises = [...noises, ...(rise ? [ringNoise(rise)] : []), ...drips.map(({ position, strength, waterDepth }): Noise => ({ kind: 'drip', position, strength, wet: waterDepth > 0, waterDepth, own: false, ground: 'rock' }))];
      sinceWaterSearch += seconds;
      if (sinceWaterSearch >= WATER_SEARCH_SECONDS) {
        water = caverns?.isBeneath() ? null : nearestWater(walker.position, walker.forward, waters);
        sinceWaterSearch = 0;
      }
    },
    ride: (at, forward, seconds, isElsewhere = false) => {
      if (isElsewhere) caverns?.attend(at);
      else caverns?.leave();
      climbing.abandon();
      falling.abandon();
      sprawling.abandon();
      seating.abandon();
      handling.letGo();
      gliding.abandon(shown);
      gliding.hide();
      book.hang(shown);
      book.hide();
      boarding.recall();
      boarding.hang(shown);
      boarding.forget();
      boarding.hide();
      isOnFoot = false;
      standsNowhere();
      const moved = sub(at, walker.position);
      walker = { ...walker, position: at, forward: normalize(tangentPart(forward, normalize(at))), speed: 0, fallSpeed: 0, grounded: false, swim: 0, wading: 0 };
      shown = Object.fromEntries(Object.entries(shown).map(([joint, place]) => [joint, add(place, moved)])) as unknown as BodyPose;
      [shownBefore, steadyBefore, steady] = [shown, shown, shown];
      [impacts, noises, wetLimbs] = [[], [], limbsInWater(shown, shown, seconds, waters)];
      elapsed += seconds;
      blow({ position: at, velocity: scale(moved, 1 / seconds) }, seconds);
      effort = stepEffort(effort, [], seconds);
      breath = stepBreath(breath, effort.exertion, 0, seconds);
      herd.step({ seconds: elapsed, stranger: walker, sounds: [], clockAt }, seconds, terrain);
      stepCompany(at, seconds);
    },
    teleport,
    mount: (being) => {
      const under = climbing.mount(being, walker, elapsed);
      if (!under) return false;
      teleport(normalize(under));
      const at = climbing.mount(being, walker, elapsed)!;
      const risen = sub(at, walker.position);
      walker = { ...walker, position: at };
      shown = Object.fromEntries(Object.entries(shown).map(([joint, place]) => [joint, add(place, risen)])) as unknown as BodyPose;
      [shownBefore, steadyBefore, steady] = [shown, shown, shown];
      return true;
    },
    self,
    embody,
    showAs: (seen) => {
      embody({ ...self(), ...seen, shownBefore: shown });
      gliding.hold({ pose: shown, hands }, walker, 0);
      book.hang(shown);
      boarding.hang(shown);
    },
    carry,
    borneBy: () => borneBy,
    skip: (seconds) => {
      elapsed += Math.max(0, seconds);
    },
    keep: () => {
      const own = self();
      const kept = { untouched, monster, elapsed, headTurn, steadyBefore, steady, wetLimbs, water, effort, breath, hasStoodStill };
      const restores = [herd.keep(), stillness.keep(), rises.keep(), ripples.keep(), dodging.keep(), touchdowns.keep(), keptTogether(withTheBeing), handling.keep(), balancing.keep(), handsInRange.keep(), touching.keep(), yielding.keep(), ...(boating ? [boating.hands.keep()] : []), stumbling.keep(), descending.keep(), nearness.keep(), felt.keep(), falling.keep(), thrust.keep(), climbing.keep(), sprawling.keep()];
      return () => {
        embody(own);
        ({ untouched, monster, elapsed, headTurn, steadyBefore, steady, wetLimbs, water, effort, breath, hasStoodStill } = kept);
        [impacts, noises] = [[], []];
        footprints.forgetAfter(elapsed);
        caverns?.attend(walker.position);
        restores.forEach((restore) => restore());
      };
    },
    walker: () => walker,
    isOnFoot: () => isOnFoot,
    footDrags: () => (isOnFoot ? SIDES.map((side) => dragOf(shown, side, footingAround(ground, walker))) : isOnTheBoard() ? thrust.drags(OWN_BOARD, elapsed) : []),
    body: () => shown,
    hands: () => hands,
    headTurn: () => headTurn,
    overSteps: () => aboveTheStep(riding, walker),
    plantedFeet: () => SIDES.filter((side) => turning.feet[side].mode === 'held'),
    impacts: () => impacts,
    noises: () => noises,
    touchdowns: touchdowns.recent,
    strikes: () => thrust.strikes(elapsed),
    besideOthers: (boards) => {
      othersBoards = boards;
    },
    limbsInWater: () => wetLimbs,
    nearestWater: () => water,
    effort: () => effort,
    breath: () => breath,
    chestSwell: () => lungFill(breath) * (CHEST_SWELL.resting + CHEST_SWELL.labouring * breath.depth),
    seconds: () => elapsed,
    sun: () => planetTurn.sunAt(elapsed),
    clockAt,
    creatures: herd.creatures,
    awakeCreatures: herd.awake,
    monster: () => monster,
    isAboard: () => boating?.isAboard() === true,
    isBoarding: () => comingAlongside !== null || boating?.isCrossing() === true,
    stepAboard: () => {
      if (!boating || joining || isOnTheBoard() || sprawling.isSprawling() || climbing.isClimbing() || seating.isSeated() || gliding.isFlying() || aloft(walker)) return false;
      if (boating.isAboard()) return boating.leave() || leapOff(boating);
      goesFor = 'boat';
      hasStoodStill = false;
      if (comingAlongside === null && boating.inReach(walker.position)) comingAlongside = 0;
      if (comingAlongside !== null) gliding.putAway();
      return comingAlongside !== null;
    },
    gliding,
    falling,
    stumbling,
    sailing: boating ?? NO_SAILING,
    pressing,
    accompany: (company) => {
      company.enter(rigid);
      sprawling.meet(company.heavies);
      companies.push(company);
    },
    sprawling,
    nearGlider: () => !isOnTheBoard() && gliding.inReach(walker.position) && boating?.isAboard() !== true,
    climbing,
    nearHold: () => (mayTakeHold() ? climbing.inReach() : null),
    seating,
    stillness,
    handling,
    atHand,
    tendAtHand: () => {
      if (seating.isSeated()) return handling.sip() || seating.rise();
      if (comingAlongside !== null) {
        comingAlongside = null;
        return false;
      }
      seating.settle(walker.position, underfoot());
      const offer = joining ? null : atHand();
      if (!offer) return false;
      const isThing = offer.does === 'take' || offer.does === 'put';
      if (!(isThing ? handling.choose(walker, underfoot()) : seating.choose(walker.position, underfoot()))) return false;
      [goesFor, comingAlongside, hasStoodStill, isHeldUp] = [isThing ? 'thing' : 'seat', 0, false, false];
      gliding.putAway();
      if (isThing) [book, boarding].forEach((thing) => thing.putAway());
      return true;
    },
    turnWings: () => {
      if (boating?.isAboard()) return boating.turnAloft();
      if (sprawling.isSprawling() || climbing.isClimbing() || seating.isSeated() || handling.isTending() || handling.isCarrying()) return false;
      if (falling.isFalling() && gliding.isStowed()) {
        opensOnceUpright = gliding.stage() === 'back';
        return opensOnceUpright;
      }
      if (isOnTheBoard() || !gliding.inReach(walker.position)) return gliding.turnWings();
      if (joining || aloft(walker)) return false;
      [goesFor, comingAlongside] = ['glider', comingAlongside === null ? 0 : null];
      return true;
    },
    book,
    takeBook: (found) => hasFreeHands() && !joining && !aloft(walker) && !swimming(walker) && book.take(found),
    turnBook: () => hasFreeHands() && book.turnHand(),
    turnReading: () => {
      return hasFreeHands() && book.turnReading();
    },
    turnPage: (way) => hasFreeHands() && book.turnPage(way),
    turnStaff: () => !handling.isCarrying() && !handling.isTending() && boating?.isAboard() !== true && !sprawling.isSprawling() && !climbing.isClimbing() && !seating.isSeated() && gliding.turnHand(),
    boarding,
    turnRide,
    turnBoard: () => hasFreeHands() && boarding.turnHand(),
    befriend: (at) => {
      isFriend = true;
      monster = risingAt(monster, at, walker.position);
    },
    seenFrom: (from) => {
      eye = from;
    },
    looksToward: (direction) => {
      looksToward = direction;
    },
    raiseHost: (at, whom) => {
      guest = whom;
      monster = risingAt(monster, at, walker.position);
    },
    lullMonster: () => {
      monster = lulled(monster);
    },
    turnMonster: (form) => {
      monster = turnedInto(monster, form);
    },
    lendLegs: (lent) => {
      legs = lent;
    },
    resumeMonster: (form) => {
      monster = { ...monster, form };
    },
  };
}
