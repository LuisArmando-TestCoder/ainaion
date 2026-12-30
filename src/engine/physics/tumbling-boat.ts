/** @central A boat that its rower has left in the air. The flight ends and it is weight again: the hull and both oars are rigid bodies of the one world, the oars turn in their rowlocks and knock against the hull, and a blow that pulls a lock harder than it bears tears it out. It strikes whatever else is solid, floats where it meets water, and when it has lain a while it fades out; `lightOf` says how much light dust it sheds on the way. How bodies fall, turn and strike is the business of physics/rigid, how water carries them that of buoyancy.ts; here is what a boat is made of, how it sounds and when it goes. */
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { turnAbout } from '../math/quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, dot, length, normalize, sub, type Vec3 } from '../math/vec3.ts';
import { halfBeamAt, keelAt, OAR, ROWBOAT, sheerAt } from '../world/rowboat.ts';
import { floatOn, type Floats } from './buoyancy.ts';
import type { FloatWorld } from './floating.ts';
import { type Heavy, heavyOf } from './heavy-things.ts';
import { type BodyId, box, type BoxPart, capsule, coneJoint, type JointId, type RigidMotion, type RigidStep } from './rigid/index.ts';
import { landOf, MATTERS, type RigidBodies } from './rigid-bodies.ts';
import { createShiftingLand, type ShiftingLand } from './rigid-land.ts';
import { acrossSign, BOAT_SIDES, HULL, type Placed, placedPoint } from './rowboat.ts';
import { gravityOf } from './walker.ts';

export const TUMBLING = {
  hull: { plank: 0.03, chine: 0.8, stations: [ROWBOAT.stern, 0.6, 2.05], half: [0.55, 0.29, 1.95], middle: [0, 0.13, 0.15], drag: { through: 0.06, turning: 0.35, touching: 0.8 }, quietest: 0.7, loudest: 9 },
  oar: { mass: 4.2, half: [0.05, 0.025, 1.315], middle: [0, 0, 0.635], drag: { through: 0.2, turning: 0.6, touching: 1 }, quietest: 0.5, loudest: 6 },
  lock: { swings: 1.25, bears: 9000 },
  soundsAgainAfter: 0.14,
  liesFor: 1.6,
  longest: 45,
  bobsBelow: 0.4,
  fades: 3.2,
  sheds: { falling: 0.45, fading: 1 },
  returns: 2.5,
} as const;

export type TumblingSound = 'hull' | 'oar' | 'stroke';

export interface Clatter {
  readonly kind: TumblingSound;
  readonly at: Vec3;
  readonly strength: number;
}

interface Fallen {
  readonly body: BodyId;
  readonly sounds: 'hull' | 'oar';
  readonly motion: RigidMotion;
  readonly quietFor: number;
  readonly wet: number;
  readonly splashed: number;
}

interface FallenOar extends Fallen {
  readonly lock: JointId | null;
}

export interface TumblingBoat {
  readonly hull: Fallen;
  readonly oars: readonly FallenOar[];
  readonly ground: ShiftingLand;
  readonly struck: boolean;
  readonly seconds: number;
  readonly restedFor: number;
  readonly fading: number;
}

export interface LeftBehind {
  readonly hull: Placed;
  readonly oars: readonly Placed[];
  readonly velocity: Vec3;
  readonly spin: Vec3;
  readonly shove: { readonly at: Vec3; readonly impulse: Vec3 };
}

export interface Tumbled {
  readonly boat: TumblingBoat;
  readonly sounds: readonly Clatter[];
}


interface Station {
  readonly z: number;
  readonly wide: number;
  readonly keel: number;
  readonly sheer: number;
}

const { plank: PLANK, chine: CHINE } = TUMBLING.hull;
const stationAt = (z: number): Station => ({ z, wide: halfBeamAt(z) - PLANK, keel: keelAt(z), sheer: sheerAt(z) });
const between = (one: number, other: number): number => (one + other) / 2;

function wallBetween(aft: Station, fore: Station, sign: number): BoxPart {
  const [across, along] = [sign * (fore.wide - aft.wide), fore.z - aft.z];
  const [low, high] = [between(aft.keel, fore.keel), between(aft.sheer, fore.sheer)];
  return box([PLANK, (high - low) / 2, Math.hypot(across, along) / 2], [sign * between(aft.wide, fore.wide), between(low, high), between(aft.z, fore.z)], turnAbout([0, 1, 0], Math.atan2(across, along)));
}

function floorBetween(aft: Station, fore: Station): BoxPart {
  return box([between(aft.wide, fore.wide) * CHINE, PLANK, ((fore.z - aft.z) / 2) * CHINE], [0, between(aft.keel, fore.keel) + PLANK, between(aft.z, fore.z)]);
}

export function hullParts(): readonly BoxPart[] {
  const stations = TUMBLING.hull.stations.map(stationAt);
  const { z, wide, keel, sheer } = stations[0]!;
  const transom = box([wide, (sheer - keel) / 2, PLANK], [0, between(sheer, keel), z]);
  return [transom, ...stations.slice(1).flatMap((fore, index) => [floorBetween(stations[index]!, fore), ...[1, -1].map((sign) => wallBetween(stations[index]!, fore, sign))])];
}

const OAR_SHAPE = [capsule([0, 0, -OAR.inboard], [0, 0, OAR.bladeFrom], OAR.shaft), box([OAR.bladeHalfWide, 0.012, (OAR.outboard - OAR.bladeFrom) / 2], [0, 0, between(OAR.bladeFrom, OAR.outboard)])];
export const HULL_SHAPE = hullParts();
const HULL_FLOATS: Floats = { kilograms: HULL.mass, feels: [-1, 1].flatMap((side) => [-1.4, 1.5].map((z): Vec3 => [side * halfBeamAt(z), 0, z])) };
const OAR_FLOATS: Floats = { kilograms: TUMBLING.oar.mass, feels: [[0, 0, -OAR.inboard], [0, 0, OAR.bladeCentre]] };

const fallenAs = (rigid: RigidBodies, body: BodyId, sounds: Fallen['sounds']): Fallen => ({ body, sounds, motion: rigid.motion(body), quietFor: 0, wet: 0, splashed: 0 });
const angleBetween = (one: Vec3, other: Vec3): number => Math.acos(Math.max(-1, Math.min(1, dot(one, other))));

export function letFall({ hull, oars, velocity, spin, shove }: LeftBehind, rigid: RigidBodies): TumblingBoat {
  const ground = createShiftingLand();
  const common = { motion: 'dynamic', spin, land: ground.land } as const;
  const body = rigid.add({ ...common, ...hull, velocity, layer: 'craft', matter: MATTERS.hull, parts: HULL_SHAPE, kilograms: HULL.mass, drag: TUMBLING.hull.drag });
  const blades = oars.map((oar, index): FallenOar => {
    const id = rigid.add({ ...common, ...oar, velocity: add(velocity, cross(spin, sub(oar.at, hull.at))), layer: 'part', matter: MATTERS.oar, parts: OAR_SHAPE, kilograms: TUMBLING.oar.mass, drag: TUMBLING.oar.drag });
    const outboard = rotateByQuaternion(hull.turn, [acrossSign(BOAT_SIDES[index]!), 0, 0]);
    const along = rotateByQuaternion(oar.turn, [0, 0, 1]);
    const swing = Math.max(TUMBLING.lock.swings, angleBetween(outboard, along));
    const lock = rigid.join({ ...coneJoint({ one: body, other: id, at: oar.at, axis: outboard }, swing, [-Infinity, Infinity]), otherAxis: along, bears: TUMBLING.lock.bears, touch: true });
    return { ...fallenAs(rigid, id, 'oar'), lock };
  });
  rigid.strike(body, shove.impulse, shove.at);
  return { hull: fallenAs(rigid, body, 'hull'), oars: blades, ground, struck: false, seconds: 0, restedFor: 0, fading: 0 };
}

export const bodiesOf = ({ hull, oars }: TumblingBoat): readonly Fallen[] => [hull, ...oars];

export function floated(boat: TumblingBoat, rigid: RigidBodies, world: FloatWorld): TumblingBoat {
  const here = world.groundAt(boat.hull.motion.at);
  boat.ground.follow(landOf(here));
  const wetted = <F extends Fallen>(fallen: F, floats: Floats): F => {
    const { at, velocity } = fallen.motion;
    const wet = floatOn(rigid, fallen.body, floats, world, gravityOf(here, at));
    return { ...fallen, wet, splashed: wet > 0 && fallen.wet === 0 ? Math.max(0, -dot(velocity, normalize(at))) : 0 };
  };
  return { ...boat, hull: wetted(boat.hull, HULL_FLOATS), oars: boat.oars.map((oar) => wetted(oar, OAR_FLOATS)) };
}

function heardFrom<F extends Fallen>(before: F, rigid: RigidBodies, struck: number, seconds: number): { readonly fallen: F; readonly sounds: readonly Clatter[] } {
  const { quietest, loudest } = TUMBLING[before.sounds];
  const motion = rigid.motion(before.body);
  const isHeard = struck > quietest && before.quietFor + seconds > TUMBLING.soundsAgainAfter;
  const heardAs = (kind: TumblingSound, speed: number): Clatter => ({ kind, at: motion.at, strength: Math.min(1, speed / loudest) });
  return {
    fallen: { ...before, motion, quietFor: isHeard ? 0 : before.quietFor + seconds },
    sounds: [...(before.splashed > quietest ? [heardAs('stroke', before.splashed)] : []), ...(isHeard ? [heardAs(before.sounds, struck)] : [])],
  };
}

export function tumbled(boat: TumblingBoat, rigid: RigidBodies, { impacts, broken }: RigidStep, seconds: number): Tumbled {
  const blades = new Set(boat.oars.map(({ body }) => body));
  const struckOf = (body: BodyId): number => Math.max(0, ...impacts.filter(({ one, other }) => one === body || other === body).map(({ speed }) => speed));
  const byOthers = impacts.filter(({ one, other }) => (one === boat.hull.body && !blades.has(other)) || (other === boat.hull.body && (one === null || !blades.has(one))));
  const strikes = Math.max(0, ...byOthers.map(({ speed }) => speed));
  const hull = heardFrom(boat.hull, rigid, strikes, seconds);
  const oars = boat.oars.map((oar) => heardFrom({ ...oar, lock: oar.lock !== null && broken.includes(oar.lock) ? null : oar.lock }, rigid, struckOf(oar.body), seconds));
  const { body, wet, motion } = hull.fallen;
  const struck = boat.struck || strikes > 0 || wet > 0;
  const isResting = rigid.isAsleep(body) || (wet > 0 && Math.abs(dot(motion.velocity, normalize(motion.at))) < TUMBLING.bobsBelow);
  const restedFor = boat.restedFor + (isResting || (struck && boat.restedFor > 0) ? seconds : 0);
  const isFading = restedFor > TUMBLING.liesFor || boat.seconds > TUMBLING.longest;
  return {
    boat: { ...boat, hull: hull.fallen, oars: oars.map(({ fallen }) => fallen), struck, seconds: boat.seconds + seconds, restedFor, fading: Math.min(1, boat.fading + (isFading ? seconds / TUMBLING.fades : 0)) },
    sounds: [hull, ...oars].flatMap(({ sounds }) => sounds),
  };
}

export function heaviesOf({ hull, oars }: TumblingBoat): readonly Heavy[] {
  const heavy = ({ motion }: Fallen, { half, middle }: { readonly half: Vec3; readonly middle: Vec3 }, kilograms: number): Heavy => {
    const at = placedPoint(motion, middle);
    return heavyOf({ ...motion, at, velocity: add(motion.velocity, cross(motion.spin, sub(at, motion.at))) }, half, kilograms);
  };
  return [heavy(hull, TUMBLING.hull, HULL.mass), ...oars.map((oar) => heavy(oar, TUMBLING.oar, TUMBLING.oar.mass))];
}

export const rowsOf = (boat: TumblingBoat): readonly Placed[] => bodiesOf(boat).map(({ motion: { turn, at } }) => ({ turn, at }));
export const isGone = ({ fading }: TumblingBoat): boolean => fading >= 1;

export function lightOf({ fading, hull, struck }: TumblingBoat): number {
  const { falling, fading: most } = TUMBLING.sheds;
  const trails = struck ? 0.4 * falling : falling * smoothstep(0, 6, length(hull.motion.velocity)) + 0.15;
  return Math.max(trails, most * smoothstep(0, 0.2, fading) * (1 - smoothstep(0.75, 1, fading)));
}
