/** @central A boat that its rower has left in the air. The flight ends and it is weight again: the hull and both oars are rigid bodies, the oars turn in their rowlocks and knock against the hull, and a hard blow tears them out. It floats where it meets water. When it has lain a while it fades out, and `lightOf` says how much light dust it sheds on the way. The bodies are the boxes of falling-board.ts, the same that loose planks are; everything that asks for a body's motion here goes through `Part`, so a new core has one place to enter. */
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { halfBeamAt, OAR, ROWBOAT } from '../world/rowboat.ts';
import { type BoardMotion, givesWay, pushedAt, speedAt, stepBoard } from './falling-board.ts';
import type { FloatWorld } from './floating.ts';
import { acrossSign, type BoatSide, HULL, type Placed, placedInside, placedPoint } from './rowboat.ts';
import { gravityOf } from './walker.ts';

export const TUMBLING = {
  hull: { half: [0.55, 0.29, 1.95], middle: [0, 0.13, 0.15], quietest: 0.7, loudest: 9 },
  oar: { half: [0.05, 0.025, 1.315], middle: [0, 0, 0.635], mass: 4.2, quietest: 0.5, loudest: 6 },
  lock: { rounds: 5, corrects: 0.25, tearsAt: 7 },
  floats: { sinksTo: 0.12, over: 0.5, lifts: 2.6, drags: 4 },
  soundsAgainAfter: 0.14,
  liesFor: 1.6,
  longest: 45,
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

interface Part {
  readonly half: Vec3;
  readonly middle: Vec3;
  readonly mass: number;
  readonly motion: BoardMotion;
  readonly sounds: 'hull' | 'oar';
  readonly quietFor: number;
  readonly isWet: boolean;
}

interface OarPart extends Part {
  readonly side: BoatSide;
  readonly lock: Vec3 | null;
}

export interface TumblingBoat {
  readonly hull: Part;
  readonly oars: readonly OarPart[];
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

const NOWHERE_TO_BE_HEARD: readonly Clatter[] = [];

function partOf({ turn, at }: Placed, shape: { readonly half: Vec3; readonly middle: Vec3 }, mass: number, sounds: Part['sounds'], velocityAt: (at: Vec3) => Vec3, spin: Vec3): Part {
  const middle = placedPoint({ turn, at }, shape.middle);
  return { half: shape.half, middle: shape.middle, mass, sounds, quietFor: 0, isWet: false, motion: { at: middle, turn, velocity: velocityAt(middle), spin, stillFor: 0, awakeFor: 0 } };
}

const placedAs = ({ motion: { at, turn }, middle }: Part): Placed => ({ turn, at: sub(at, rotateByQuaternion(turn, middle)) });
const armTo = ({ motion }: Part, at: Vec3): Vec3 => sub(at, motion.at);
const pushed = <P extends Part>(part: P, at: Vec3, impulse: Vec3): P => ({ ...part, motion: pushedAt(part.motion, part.half, armTo(part, at), scale(impulse, 1 / part.mass)) });
const easeOf = (part: Part, at: Vec3, toward: Vec3): number => givesWay(part.motion.turn, part.half, armTo(part, at), toward) / part.mass;

export function letFall({ hull, oars, velocity, spin, shove }: LeftBehind): TumblingBoat {
  const velocityAt = (at: Vec3): Vec3 => add(velocity, cross(spin, sub(at, hull.at)));
  return {
    hull: pushed(partOf(hull, TUMBLING.hull, HULL.mass, 'hull', velocityAt, spin), shove.at, shove.impulse),
    oars: oars.map((oar, side) => ({ ...partOf(oar, TUMBLING.oar, TUMBLING.oar.mass, 'oar', velocityAt, spin), side: side as BoatSide, lock: placedInside(hull, oar.at) })),
    struck: false,
    seconds: 0,
    restedFor: 0,
    fading: 0,
  };
}

function pushedApart(hull: Part, oar: OarPart, onHull: Vec3, onOar: Vec3, wanted: Vec3): readonly [Part, OarPart] {
  const size = length(wanted);
  if (size < 1e-6) return [hull, oar];
  const toward = scale(wanted, 1 / size);
  const impulse = scale(toward, size / (easeOf(hull, onHull, toward) + easeOf(oar, onOar, toward)));
  return [pushed(hull, onHull, scale(impulse, -1)), pushed(oar, onOar, impulse)];
}

const pointSpeed = (part: Part, at: Vec3): Vec3 => speedAt(part.motion, armTo(part, at));

function heldInLock(hull: Part, oar: OarPart, seconds: number): readonly [Part, OarPart] {
  if (!oar.lock) return [hull, oar];
  let [body, arm] = [hull, oar];
  const [onHull, onOar] = [placedPoint(placedAs(hull), oar.lock), placedAs(oar).at];
  const astray = scale(sub(onHull, onOar), TUMBLING.lock.corrects / seconds);
  for (let round = 0; round < TUMBLING.lock.rounds; round++) [body, arm] = pushedApart(body, arm, onHull, onOar, add(sub(pointSpeed(body, onHull), pointSpeed(arm, onOar)), astray));
  return [body, arm];
}

function keptOutboard(hull: Part, oar: OarPart, seconds: number): { readonly parts: readonly [Part, OarPart]; readonly struck: number } {
  if (!oar.lock) return { parts: [hull, oar], struck: 0 };
  const placed = placedAs(hull);
  const blade = placedPoint(placedAs(oar), [0, 0, OAR.bladeCentre]);
  const [x, y, z] = placedInside(placed, blade);
  const sign = acrossSign(oar.side);
  const beam = z > ROWBOAT.stern && z < ROWBOAT.bow ? halfBeamAt(z) : 0;
  const depth = beam - sign * x;
  if (depth <= 0 || y > OAR.lockHeight) return { parts: [hull, oar], struck: 0 };
  const away = rotateByQuaternion(placed.turn, [sign, 0, 0]);
  const closing = -dot(sub(pointSpeed(oar, blade), pointSpeed(hull, blade)), away);
  const wanted = Math.max(0, closing) + Math.min(1.5, (depth * TUMBLING.lock.corrects) / seconds);
  return { parts: pushedApart(hull, oar, blade, blade, scale(away, wanted)), struck: Math.max(0, closing) };
}

function fallen<P extends Part>(part: P, { groundAt, waterAt }: FloatWorld, seconds: number): { readonly part: P; readonly struck: number; readonly splash: number; readonly isStill: boolean } {
  const { sinksTo, over, lifts, drags } = TUMBLING.floats;
  const { at } = part.motion;
  const ground = groundAt(at);
  const level = Math.max(ground.sea ?? -Infinity, waterAt(at)?.radius ?? -Infinity);
  const sunk = Math.max(0, Math.min(1, (level + sinksTo - length(at)) / over + 0.5 * Number(level > -Infinity && length(at) < level)));
  const { motion, isStill, struck } = stepBoard(part.motion, part.half, (point) => ground.under(normalize(point)).radius, gravityOf(ground, at) * (1 - lifts * sunk), seconds);
  const kept = Math.exp(-drags * sunk * seconds);
  const isWet = sunk > 0;
  const splash = isWet && !part.isWet ? Math.max(0, -dot(part.motion.velocity, normalize(at))) : 0;
  return { part: { ...part, isWet, motion: { ...motion, velocity: scale(motion.velocity, kept), spin: scale(motion.spin, kept) } }, struck, splash, isStill: isStill || (isWet && length(motion.velocity) < 0.4) };
}

function heardFrom<P extends Part>(part: P, struck: number, splash: number, seconds: number): { readonly part: P; readonly sounds: readonly Clatter[] } {
  const { quietest, loudest } = TUMBLING[part.sounds];
  const quietFor = part.quietFor + seconds;
  const mayBeHeard = quietFor > TUMBLING.soundsAgainAfter;
  const strengthOf = (speed: number): number => Math.min(1, speed / loudest);
  const splashes: readonly Clatter[] = splash > quietest ? [{ kind: 'stroke', at: part.motion.at, strength: strengthOf(splash) }] : NOWHERE_TO_BE_HEARD;
  if (!mayBeHeard || struck < quietest) return { part: { ...part, quietFor }, sounds: splashes };
  return { part: { ...part, quietFor: 0 }, sounds: [...splashes, { kind: part.sounds, at: part.motion.at, strength: strengthOf(struck) }] };
}

export function tumble(boat: TumblingBoat, world: FloatWorld, seconds: number): Tumbled {
  let hull = boat.hull;
  const knocks = boat.oars.map(() => 0);
  const joined = boat.oars.map((before, index) => {
    const outboard = keptOutboard(hull, before, seconds);
    knocks[index] = outboard.struck;
    const [body, oar] = heldInLock(outboard.parts[0], outboard.parts[1], seconds);
    hull = body;
    return oar;
  });
  const body = fallen(hull, world, seconds);
  const isTorn = body.struck > TUMBLING.lock.tearsAt;
  const blades = joined.map((oar) => fallen({ ...oar, lock: isTorn ? null : oar.lock }, world, seconds));
  const heard = [heardFrom(body.part, body.struck, body.splash, seconds), ...blades.map(({ part, struck, splash }, index) => heardFrom(part, Math.max(struck, knocks[index]!), splash, seconds))] as const;
  const struck = boat.struck || body.struck > 0 || body.part.isWet;
  const restedFor = boat.restedFor + (body.isStill || (struck && boat.restedFor > 0) ? seconds : 0);
  const isFading = restedFor > TUMBLING.liesFor || boat.seconds > TUMBLING.longest;
  return {
    boat: { hull: heard[0].part, oars: heard.slice(1).map(({ part }) => part as OarPart), struck, seconds: boat.seconds + seconds, restedFor, fading: Math.min(1, boat.fading + (isFading ? seconds / TUMBLING.fades : 0)) },
    sounds: heard.flatMap(({ sounds }) => sounds),
  };
}

export const rowsOf = ({ hull, oars }: TumblingBoat): readonly Placed[] => [hull, ...oars].map(placedAs);
export const isGone = ({ fading }: TumblingBoat): boolean => fading >= 1;

export function lightOf({ fading, hull, struck }: TumblingBoat): number {
  const { falling, fading: most } = TUMBLING.sheds;
  const trails = struck ? 0.4 * falling : falling * smoothstep(0, 6, length(hull.motion.velocity)) + 0.15;
  return Math.max(trails, most * smoothstep(0, 0.2, fading) * (1 - smoothstep(0.75, 1, fading)));
}
