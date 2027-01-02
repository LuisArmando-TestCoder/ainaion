/** @central A rowing boat on the water, as one rigid body on the curved lake or on a river; physics/afloat.ts puts that body among the others of the world. All drag is against the water it lies in, so a current carries it off, and where the water leaps down it falls after it. It runs easily along its keel and hardly at all sideways, so it carries its way between strokes and draws a long curve when only one oar pulls. Every force from an oar acts where the blade is, and every `push` where the hands are, so a boat pushed off its middle turns. Once it has left the water it sails the air by the same strokes, and air-sailing.ts decides its height. The hull also bobs, trims and heels on springs, and it stops against the shore, stones, trunks and every circle it is kept out of. */
import { add, cross, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { joined, turnAbout, turnToBasis, undone } from '../math/quaternion.ts';
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import type { KeptClear, Mooring } from '../world/moorings.ts';
import { OAR, sheerAt, halfBeamAt, ROWBOAT } from '../world/rowboat.ts';
import { PLANET, TERRAIN } from '../world/terrain-params.ts';
import { OAR_AT_REST, stepOar, wetShare, type OarCommand, type OarState } from './oar.ts';
import { type AirBeneath, type Aloft, airBeneath, carriedByAir, hasRoof, LEAVING_WATER, SAILING, type SailGoal, type SailingHull, stepAloft, wayFromHeight } from './air-sailing.ts';
import { carriedAt, type Carried, FLOATING, type FloatWorld, restingOn } from './floating.ts';
import type { Ground } from './walker.ts';

export const HULL = {
  mass: 185,
  swayMass: 270,
  yawInertia: 235,
  surgeDrag: [7, 14.5],
  leftDrag: 34,
  swayDrag: [70, 430],
  yawDrag: [95, 250],
  skeg: 26,
  windGrip: 0.3,
  strongestWind: 9,
  substeps: 6,
  scrapes: 1.4,
  bounce: 0.12,
  footing: 0.13,
  easesOff: 0.6,
  keepsOff: 1.5,
} as const;

export const TILT = {
  heave: { spring: 4.2, damping: 0.35 },
  pitch: { spring: 3.7, damping: 0.28 },
  roll: { spring: 3.1, damping: 0.16 },
  bob: { heave: 0.02, pitch: 0.011, roll: 0.022 },
  trimPerSwing: 0.011,
  trimPerThrust: 0.00006,
  heelPerTurn: 0.03,
  rollPerLift: 0.00016,
  lightBoatRides: 0.025,
  weight: 706,
  heelStiffness: 2400,
  trimStiffness: 9000,
  trimmedFor: 0.12,
} as const;

export type BoatSide = 0 | 1;
export const PORT = 0;
export const STARBOARD = 1;
export const BOAT_SIDES: readonly BoatSide[] = [PORT, STARBOARD];
export const acrossSign = (side: BoatSide): number => (side === PORT ? 1 : -1);

interface Sprung {
  readonly at: number;
  readonly speed: number;
}

export interface BoatState {
  readonly up: Vec3;
  readonly bow: Vec3;
  readonly radius: number;
  readonly sinking: number;
  readonly velocity: Vec3;
  readonly yawRate: number;
  readonly heave: Sprung;
  readonly pitch: Sprung;
  readonly roll: Sprung;
  readonly oars: readonly [OarState, OarState];
  readonly touching: boolean;
  readonly aloft: Aloft | null;
}

export interface Placed {
  readonly turn: Quaternion;
  readonly at: Vec3;
}

export interface Load {
  readonly share: number;
  readonly across: number;
  readonly along: number;
}

export const NO_LOAD: Load = { share: 0, across: 0, along: 0 };

export interface Push {
  readonly force: Vec3;
  readonly across: number;
  readonly along: number;
}

export interface RowingForces {
  readonly commands: readonly [OarCommand, OarCommand];
  readonly swing: number;
  readonly isManned: boolean;
  readonly climbs?: number;
  readonly load: Load;
  readonly shove: number;
  readonly push?: Push | null;
  readonly wind: Vec3;
  readonly seconds: number;
}

export const SEA_AFLOAT = PLANET.radius + TERRAIN.seaLevel;
const NO_LEAN: Aloft['lean'] = { pitch: 0, roll: 0 };
const LEVEL: Sprung = { at: 0, speed: 0 };
const PROBES: readonly (readonly [x: number, z: number])[] = [[0, 2.05], [0.42, 1.25], [-0.42, 1.25], [0.68, 0], [-0.68, 0], [0.6, -1.2], [-0.6, -1.2], [0.42, -1.85], [-0.42, -1.85]];
const PROBE_STEP = 0.4;

export function mooredBoat({ up, bow, radius = SEA_AFLOAT }: Mooring): BoatState {
  return { up, bow, radius, sinking: 0, velocity: [0, 0, 0], yawRate: 0, heave: LEVEL, pitch: LEVEL, roll: LEVEL, oars: [OAR_AT_REST, OAR_AT_REST], touching: false, aloft: null };
}

export const portOf = ({ up, bow }: Pick<BoatState, 'up' | 'bow'>): Vec3 => cross(up, bow);
export const swayOf = ({ heave, pitch, roll }: BoatState): number => Math.abs(heave.speed) + Math.abs(roll.speed) * 0.5 + Math.abs(pitch.speed) * 1.1;
export const airShare = ({ aloft }: Pick<BoatState, 'aloft'>): number => aloft?.share ?? 0;
export const surgeOf = ({ velocity, bow }: BoatState): number => dot(velocity, bow);

export function hullPlaced(boat: BoatState): Placed {
  const level = turnToBasis(portOf(boat), boat.up, boat.bow);
  return { turn: joined(level, joined(turnAbout([1, 0, 0], -boat.pitch.at), turnAbout([0, 0, 1], boat.roll.at))), at: scale(boat.up, boat.radius + boat.heave.at) };
}

export const placedPoint = ({ turn, at }: Placed, local: Vec3): Vec3 => add(at, rotateByQuaternion(turn, local));
export const placedInside = ({ turn, at }: Placed, world: Vec3): Vec3 => rotateByQuaternion(undone(turn), sub(world, at));
export const placedWithin = (outer: Placed, inner: Placed): Placed => ({ turn: joined(outer.turn, inner.turn), at: placedPoint(outer, inner.at) });

export function seenFromAbove(boat: BoatState, world: Vec3): readonly [number, number] {
  const away = scale(sub(normalize(world), boat.up), boat.radius);
  return [dot(away, portOf(boat)), dot(away, boat.bow)];
}

export function overHull(boat: BoatState, world: Vec3): { readonly height: number; readonly beside: number } {
  const [x, z] = seenFromAbove(boat, world);
  const along = Math.max(ROWBOAT.stern, Math.min(ROWBOAT.bow, z));
  return { height: boat.radius + boat.heave.at + sheerAt(along), beside: Math.hypot(Math.max(0, Math.abs(x) - halfBeamAt(along)), z - along) };
}

const drag = (speed: number, [slow, fast]: readonly [number, number]): number => -(slow + fast * Math.abs(speed)) * speed;

function sprung({ at, speed }: Sprung, target: number, { spring, damping }: { readonly spring: number; readonly damping: number }, seconds: number): Sprung {
  const quicker = speed + (spring * spring * (target - at) - 2 * damping * spring * speed) * seconds;
  return { at: at + quicker * seconds, speed: quicker };
}

export function bobAt(up: Vec3, seconds: number): { readonly heave: number; readonly pitch: number; readonly roll: number } {
  const place = up[0] * 170 + up[2] * 130;
  const wave = (rate: number, phase: number): number => 0.62 * Math.sin(rate * seconds + place + phase) + 0.38 * Math.sin(rate * 1.63 * seconds - place * 0.7 + phase * 2.1);
  return { heave: TILT.bob.heave * wave(1.15, 0), pitch: TILT.bob.pitch * wave(1.32, 1.7), roll: TILT.bob.roll * wave(1.05, 3.1) };
}

interface Moving {
  readonly boat: BoatState;
  readonly thrust: number;
  readonly lift: number;
}

function rowedFor(boat: BoatState, { commands, wind, isManned, push }: RowingForces, { runs, turns }: Carried, seconds: number): Moving {
  const port = portOf(boat);
  const past = sub(boat.velocity, runs);
  const [sway, surge] = [dot(past, port), dot(past, boat.bow)];
  const blown = Math.min(HULL.strongestWind, length(wind)) * HULL.windGrip * (1 - airShare(boat));
  let across = drag(sway, HULL.swayDrag) + dot(wind, port) * blown;
  let ahead = drag(surge, HULL.surgeDrag) - (isManned ? 0 : HULL.leftDrag * surge) + dot(wind, boat.bow) * blown + (boat.aloft ? wayFromHeight(boat.aloft) : 0);
  let turning = drag(boat.yawRate - turns, HULL.yawDrag) + HULL.skeg * sway * Math.abs(surge);
  if (push) {
    const [aside, onward] = [dot(push.force, port), dot(push.force, boat.bow)];
    across += aside;
    ahead += onward;
    turning += push.along * aside - push.across * onward;
  }
  let [thrust, lift] = [0, 0];
  const oars = BOAT_SIDES.map((side) => {
    const sign = acrossSign(side);
    const oar = boat.oars[side];
    const [c, s] = [Math.cos(oar.sweep), Math.sin(oar.sweep)];
    const [x, z] = [sign * (OAR.lockAcross + OAR.bladeCentre * c), OAR.lockAlong + OAR.bladeCentre * s];
    const normal = [-sign * s, c] as const;
    const waterPast = (sway + boat.yawRate * z) * normal[0] + (surge - boat.yawRate * x) * normal[1];
    const mate = side === PORT ? STARBOARD : PORT;
    const stepped = stepOar(oar, commands[side], { oar: boat.oars[mate], command: commands[mate] }, waterPast, seconds);
    const [fx, fz] = [stepped.force * normal[0], stepped.force * normal[1]];
    across += fx;
    ahead += fz;
    turning += z * fx - x * fz;
    thrust += fz;
    lift += sign * Math.abs(stepped.force);
    return stepped.oar;
  }) as unknown as readonly [OarState, OarState];
  const velocity = add(boat.velocity, add(scale(port, (across / HULL.swayMass) * seconds), scale(boat.bow, (ahead / HULL.mass) * seconds)));
  const yawRate = boat.yawRate + (turning / HULL.yawInertia) * seconds;
  const up = normalize(add(boat.up, scale(velocity, seconds / boat.radius)));
  const bow = normalize(tangentPart(rotateAround(boat.bow, boat.up, yawRate * seconds), up));
  const run = tangentPart(velocity, up);
  return { boat: { ...boat, up, bow, velocity: scale(run, length(run) > 0 ? length(velocity) / length(run) : 1), yawRate, oars }, thrust, lift };
}

function tilted(boat: BoatState, { swing, load, seconds: now }: RowingForces, thrust: number, lift: number, seconds: number): BoatState {
  const bob = bobAt(boat.up, now);
  const { aloft } = boat;
  const share = airShare(boat);
  const swells = aloft?.isGrounded ? 0 : 1 + (SAILING.bobs - 1) * share;
  const heels = TILT.heelPerTurn * (1 - share) - SAILING.banksPerTurn * share;
  const leans = aloft?.lean ?? NO_LEAN;
  return {
    ...boat,
    heave: sprung(boat.heave, swells * bob.heave + TILT.lightBoatRides * (1 - load.share) * (1 - share), TILT.heave, seconds),
    pitch: sprung(boat.pitch, swells * bob.pitch + leans.pitch + SAILING.trimPerClimb * (aloft?.climb ?? 0) * share + TILT.trimPerSwing * swing + TILT.trimPerThrust * thrust - (TILT.weight * load.share * (load.along - TILT.trimmedFor)) / TILT.trimStiffness, TILT.pitch, seconds),
    roll: sprung(boat.roll, swells * bob.roll + leans.roll + heels * boat.yawRate * surgeOf(boat) + TILT.rollPerLift * lift - (TILT.weight * load.share * load.across) / TILT.heelStiffness, TILT.roll, seconds),
  };
}

function pushedOff(boat: BoatState, x: number, z: number, away: Vec3, depth: number): BoatState {
  const port = portOf(boat);
  const [nx, nz] = [dot(away, port), dot(away, boat.bow)];
  const [vx, vz] = [dot(boat.velocity, port) + boat.yawRate * z, dot(boat.velocity, boat.bow) - boat.yawRate * x];
  const closing = vx * nx + vz * nz;
  const arm = z * nx - x * nz;
  const impulse = Math.max(0, -(1 + HULL.bounce) * closing) / (1 / HULL.mass + (arm * arm) / HULL.yawInertia);
  const up = normalize(add(boat.up, scale(away, Math.min(0.03, depth * 0.2) / boat.radius)));
  return { ...boat, up, bow: normalize(tangentPart(boat.bow, up)), velocity: tangentPart(add(boat.velocity, scale(away, impulse / HULL.mass)), up), yawRate: boat.yawRate + (arm * impulse) / HULL.yawInertia, touching: true };
}

function heldOffShore(boat: BoatState, ground: Ground, kept: readonly KeptClear[], seconds: number): BoatState {
  const start: BoatState = { ...boat, touching: false };
  const held = PROBES.reduce((now, [x, z]) => {
    const port = portOf(now);
    const spot = normalize(add(scale(now.up, now.radius), add(scale(port, x), scale(now.bow, z))));
    const leaning = now.aloft ? now.pitch.at * z + now.roll.at * x : 0;
    const sunk = (direction: Vec3): number => ground.under(direction).radius - (now.radius + leaning - HULL.footing);
    const depth = sunk(spot);
    if (depth > 0) {
      const slope = (along: Vec3): number => Math.max(-1, Math.min(1, sunk(normalize(add(spot, scale(along, -PROBE_STEP / now.radius)))) - sunk(normalize(add(spot, scale(along, PROBE_STEP / now.radius))))));
      const downhill = add(scale(port, slope(port)), scale(now.bow, slope(now.bow)));
      const inward = add(scale(port, -x), scale(now.bow, -z));
      return pushedOff(now, x, z, normalize(length(downhill) > 0.02 ? downhill : inward), depth);
    }
    const barred = kept.find(({ up, metres }) => dot(up, spot) > Math.cos(metres / now.radius));
    return barred ? pushedOff(now, x, z, normalize(tangentPart(sub(spot, barred.up), now.up)), 0.1) : now;
  }, start);
  const slowing = (held.touching ? Math.exp(-HULL.scrapes * seconds) : 1) * (held.aloft?.isGrounded ? Math.exp(-SAILING.drags * seconds) : 1);
  return { ...held, velocity: scale(held.velocity, slowing), yawRate: held.yawRate * slowing };
}

export interface Dip {
  readonly side: BoatSide;
  readonly at: Vec3;
  readonly force: number;
}

export interface BoatStep {
  readonly boat: BoatState;
  readonly dips: readonly Dip[];
}

export function oarPlaced(boat: BoatState, side: BoatSide): Placed {
  const sign = acrossSign(side);
  const { sweep, height, feather } = boat.oars[side];
  const lock: Vec3 = [sign * OAR.lockAcross, OAR.lockHeight, OAR.lockAlong];
  const tips = 1 - airShare(boat);
  const overWater = OAR.lockHeight + (boat.heave.at + boat.roll.at * lock[0] + boat.pitch.at * lock[2]) * tips;
  const dip = Math.asin(Math.max(-0.5, Math.min(0.5, (overWater - height) / OAR.bladeCentre))) + boat.roll.at * sign * tips;
  const outward: Vec3 = [sign * Math.cos(sweep) * Math.cos(dip), -Math.sin(dip), Math.sin(sweep) * Math.cos(dip)];
  const flat = normalize(sub([0, 1, 0], scale(outward, outward[1])));
  const astern = normalize(sub([0, 0, -1], scale(outward, -outward[2])));
  const over = normalize(add(scale(flat, Math.sin((feather * Math.PI) / 2)), scale(astern, Math.cos((feather * Math.PI) / 2))));
  const face = normalize(sub(over, scale(outward, dot(over, outward))));
  return { turn: turnToBasis(cross(face, outward), face, outward), at: lock };
}

export function bladeAt(boat: BoatState, side: BoatSide): Vec3 {
  return placedPoint(placedWithin(hullPlaced(boat), oarPlaced(boat, side)), [0, 0, OAR.bladeCentre]);
}

function onItsWater(boat: BoatState, radius: number, seconds: number): BoatState {
  const falls = boat.radius - radius;
  if (falls <= FLOATING.still) return { ...boat, radius, sinking: 0, heave: { ...boat.heave, speed: boat.heave.speed - Math.min(2, boat.sinking) * FLOATING.splash } };
  const sinking = boat.sinking + FLOATING.sinks * seconds;
  return { ...boat, radius: Math.max(radius, boat.radius - sinking * seconds), sinking };
}

export const sailingHull = (boat: BoatState): SailingHull => ({ up: boat.up, bow: boat.bow, port: portOf(boat), radius: boat.radius, velocity: boat.velocity });

export function sentAloft(boat: BoatState, goal: SailGoal): BoatState {
  return { ...boat, sinking: 0, aloft: { ...(boat.aloft ?? LEAVING_WATER), goal } };
}

export const mayLeaveWater = (boat: BoatState, { groundAt }: FloatWorld): boolean => !hasRoof(sailingHull(boat), PROBES, groundAt);

function sailed(boat: BoatState, around: AirBeneath, { climbs = 0, isManned }: RowingForces, seconds: number): BoatState {
  if (!boat.aloft) return boat;
  const { aloft, radius } = stepAloft(boat.aloft, boat.radius, around, { climbs, isManned }, seconds);
  const splash = aloft ? 0 : Math.max(0, -boat.aloft.climb) * FLOATING.splash;
  return { ...boat, aloft, radius, heave: { ...boat.heave, speed: boat.heave.speed - splash } };
}

export function beachedBoat(mooring: Mooring, ground: Ground): BoatState {
  const boat = mooredBoat(mooring);
  const { rises, pitch } = restingOn(ground, { ...boat, draft: ROWBOAT.draft });
  return { ...boat, heave: { at: rises, speed: 0 }, pitch: { at: pitch, speed: 0 } };
}

export function stepBoat(boat: BoatState, forces: RowingForces, world: FloatWorld, kept: readonly KeptClear[], seconds: number): BoatStep {
  const { groundAt, waterAt } = world;
  const h = seconds / HULL.substeps;
  const middle = scale(boat.up, boat.radius);
  const water = carriedAt(waterAt, sailingHull(boat));
  const around = boat.aloft && airBeneath(sailingHull(boat), PROBES, world, forces.wind);
  const carried = boat.aloft ? carriedByAir(water, boat.aloft, boat.radius, boat.up, forces.wind) : water;
  let now: BoatState = { ...boat, velocity: add(boat.velocity, scale(portOf(boat), forces.shove)) };
  let [thrust, lift] = [0, 0];
  for (let substep = 0; substep < HULL.substeps; substep++) {
    const moved = rowedFor(now, forces, carried, h);
    now = moved.boat;
    thrust += moved.thrust / HULL.substeps;
    lift += moved.lift / HULL.substeps;
  }
  const atItsHeight = around ? sailed(now, around, forces, seconds) : onItsWater(now, carried.radius, seconds);
  now = tilted(heldOffShore(atItsHeight, around ? around.ground : groundAt(middle), around ? [] : kept, seconds), forces, thrust, lift, seconds);
  const dips = now.aloft ? [] : BOAT_SIDES.filter((side) => wetShare(boat.oars[side]) === 0 && wetShare(now.oars[side]) > 0).map((side) => ({ side, at: scale(normalize(bladeAt(now, side)), now.radius), force: Math.min(1, Math.abs(surgeOf(now)) / 3 + 0.35) }));
  return { boat: now, dips };
}

export function isInFlight(boat: BoatState): boolean {
  const { aloft, pitch, roll } = boat;
  if (!aloft) return false;
  const leansOff = Math.abs(pitch.at - aloft.lean.pitch) + Math.abs(roll.at - aloft.lean.roll);
  return !aloft.isGrounded || swayOf(boat) + leansOff > SAILING.stillUnder;
}

export function wayAt({ up, bow, velocity, yawRate }: BoatState, across: number, along: number): Vec3 {
  return add(velocity, add(scale(portOf({ up, bow }), yawRate * along), scale(bow, -yawRate * across)));
}

export function movedOn(boat: BoatState, seconds: number): BoatState {
  const up = normalize(add(boat.up, scale(boat.velocity, seconds / boat.radius)));
  return { ...boat, up, bow: normalize(tangentPart(rotateAround(boat.bow, boat.up, boat.yawRate * seconds), up)) };
}

export function landedOn(boat: BoatState, velocity: Vec3, falls: number, kilograms: number): BoatState {
  const gives = kilograms / (HULL.mass + kilograms);
  return { ...boat, velocity: add(boat.velocity, tangentPart(scale(velocity, gives), boat.up)), heave: { ...boat.heave, speed: boat.heave.speed - falls * gives } };
}

export function isStill(boat: BoatState): boolean {
  return length(boat.velocity) < 0.02 && Math.abs(boat.yawRate) < 0.01;
}
