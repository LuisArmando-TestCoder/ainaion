/** @central What a thrust does to whatever lies under it, the one emitter for every vessel and every ground, with water as one more of them. A vessel hands over a `ThrustSource` each step; at a steady beat the emitter looks where the jet meets the surface and leaves a `Strike`: where the nozzle was, where the jet lands, how hard, and which matter lies there by its shares and its place. Nothing else is remembered. Whoever draws or sounds it works everything out from a strike and its age, so slow motion glides, and because a moving source strikes at a steady beat, rings that spread from the strikes bunch up ahead and stretch out behind by themselves. Strikes come oldest first; one that carries on from the one before it in the same run is `joined`. How hard it strikes and how wide, `force` and `spread`, both follow one smoothstep from rest to the `fastest` of the vessel, the curve its own speed runs on; `paceOf` is the one place that says so, and every ground and the water follow it. What flies up stands in two `wings`, one at each side of the way, and THRUST.wings holds their every number. Each is `steady` high at an even pace, whatever that pace throws, and rises towards `most` by a smoothstep over the exponential of how hard the vessel hastens, a turn's pull to the side as much as a push ahead. Then each is divided by how far the vessel leans towards that wing's own side, so the inner wing of a turn sinks and the outer one stays tall. Lean and drift are read from how it stands over the ground and where it goes, so whoever is seen to lean has wings that agree, whether here or far over the line. A vessel that stands on its side strikes nothing. Each vessel keeps its own `most` strikes, and a strike carries the `share` of the matter its vessel may throw: the nearest `crowd` of other people's vessels split theirs, and one that strikes already keeps its turn until another is clearly nearer, so ten riders cost what two do. A vessel that glides without thrust still strikes, with no force. Nobody riding means no work at all. */
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import type { Pose } from '../math/pose.ts';
import type { Restore } from '../math/restore.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Place } from '../mappings/places/index.ts';
import { asMatter, type MatterHere, type MatterShares } from '../world/grounds.ts';
import { PURE } from '../world/ground-kind.ts';
import { waterOver } from './water-over.ts';
import type { Paint } from '../world/meadow-paint.ts';
import type { FootDrag } from './footprints.ts';
import { SAND } from '../world/sand-params.ts';
import { UNKNOWN_GROUND } from './noises.ts';
import { type Ground, gravityOf } from './walker.ts';

export const THRUST = {
  beat: 0.1,
  lasts: 8,
  most: 64,
  reaches: 2.6,
  eases: 5,
  slants: 1.2,
  widens: 0.7,
  joinsWithin: 1.5,
  strays: 4,
  upright: 0.6,
  crowd: { nearest: 3, within: 120, shares: 1, keeps: 0.7 },
  feels: 0.5,
  steepest: 0.4,
  wings: { steady: 1, most: 2.4, per: 5, divides: 4, slips: 0.5, slipsFrom: 1 },
  track: { wide: 0.7, deep: 0.032 },
} as const;

export const BOARD_NOZZLE: Nozzle = { at: [0, -0.03, -0.43], wide: 0.05 };

export interface Nozzle {
  readonly at: Vec3;
  readonly wide: number;
}

export interface Wings {
  readonly left: number;
  readonly right: number;
}

export interface ThrustSource {
  readonly source: string;
  readonly pose: Pick<Pose, 'at' | 'turn'>;
  readonly nozzle: Nozzle;
  readonly thrust: number;
  readonly steer: number;
  readonly fastest: number;
  readonly velocity?: Vec3;
  readonly share?: number;
}

export interface Strike {
  readonly source: string;
  readonly since: number;
  readonly from: Vec3;
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly pull: number;
  readonly along: Vec3;
  readonly velocity: Vec3;
  readonly force: number;
  readonly wings: Wings;
  readonly steer: number;
  readonly share: number;
  readonly gap: number;
  readonly spread: number;
  readonly matter: MatterShares;
  readonly place: Place;
  readonly earth?: Paint | undefined;
  readonly flow: Vec3;
  readonly joined: boolean;
  readonly number: number;
}

export type ReadsMatter = (at: Vec3) => MatterHere;

export interface Thrust {
  readonly step: (source: ThrustSource, ground: Ground, now: number, seconds: number) => Strike | null;
  readonly strikes: (now: number) => readonly Strike[];
  readonly drags: (source: string, now: number) => readonly FootDrag[];
  readonly keep: () => Restore;
}

interface Vessel {
  readonly at: Vec3;
  readonly moves: Vec3;
  readonly hastens: Vec3;
  readonly thrust: number;
  readonly seen: number;
  readonly last: Strike | null;
  readonly drag: FootDrag | null;
}

const STILL: Vec3 = [0, 0, 0];

interface SurfaceBelow extends MatterHere {
  readonly radius: number;
  readonly flow: Vec3;
}

function surfaceBelow(ground: Ground, over: Vec3, reads: ReadsMatter | undefined): SurfaceBelow {
  const up = normalize(over);
  const floor = (ground.beneathTrees ?? ground.under)(up).radius;
  const water = waterOver(ground, over, floor);
  if (water) return { ...asMatter({ water: 1 }), radius: water.radius, flow: water.runs };
  return { ...(reads?.(scale(up, floor)) ?? asMatter(ground.mixAt?.(up) ?? PURE[UNKNOWN_GROUND])), radius: floor, flow: STILL };
}

const trackUnder = (position: Vec3, force: number, spread: number, gap: number): FootDrag => ({ side: 'thrust', position, lift: gap, plough: { width: Math.max(SAND.cellMetres, THRUST.track.wide * spread), depth: THRUST.track.deep * force } });

function normalAt(ground: Ground, over: Vec3, along: Vec3, level: number): Vec3 {
  const up = normalize(over);
  const side = cross(up, along);
  const standing = (toward: Vec3): Vec3 => {
    const beside = normalize(add(over, scale(toward, THRUST.feels)));
    return scale(beside, Math.max((ground.beneathTrees ?? ground.under)(beside).radius, ground.sea ?? -Infinity));
  };
  const middle = scale(up, level);
  const felt = cross(sub(standing(along), middle), sub(standing(side), middle));
  const facing = normalize(dot(felt, up) < 0 ? scale(felt, -1) : felt);
  return dot(facing, up) < THRUST.steepest ? up : facing;
}

interface Heading {
  readonly fore: 1 | -1;
  readonly upright: number;
  readonly back: Vec3;
  readonly right: Vec3;
  readonly slip: number;
}

function headingOf(turn: Pose['turn'], moves: Vec3, up: Vec3): Heading {
  const along = (axis: Vec3): Vec3 => normalize(rotateByQuaternion(turn, axis));
  const nose = along([0, 0, 1]);
  const fore = dot(moves, nose) < 0 ? -1 : 1;
  const [ahead, right] = [scale(nose, fore), scale(along([-1, 0, 0]), fore)];
  const slip = length(moves) < THRUST.wings.slipsFrom ? 0 : -Math.atan2(dot(moves, right), dot(moves, ahead));
  return { fore, upright: smoothstep(0, THRUST.upright, dot(along([0, 1, 0]), up)), back: normalize(tangentPart(scale(ahead, -1), up)), right, slip };
}

const leanOver = (right: Vec3, normal: Vec3): number => -Math.asin(Math.max(-1, Math.min(1, dot(right, normal))));

export function wingsOf(hastens: number, lean: number, slip = 0): Wings {
  const { steady, most, per, divides, slips } = THRUST.wings;
  const height = steady + (most - steady) * smoothstep(0, 1, 1 - Math.exp(-hastens / per));
  const turned = lean + slips * slip;
  const toward = (side: number): number => height / (1 + divides * Math.max(0, side * turned));
  return { left: toward(-1), right: toward(1) };
}

export const paceOf = (speed: number, fastest: number): number => smoothstep(0, fastest, speed);
export const forceOver = (thrust: number, pace: number, gap: number): number => thrust * pace * (1 - smoothstep(0, THRUST.reaches, gap));
export const spreadOver = ({ wide }: Nozzle, pace: number, gap: number): number => pace * (wide + THRUST.widens * gap);

export function createThrust(reads?: ReadsMatter): Thrust {
  let strikes: readonly Strike[] = [];
  let vessels: ReadonlyMap<string, Vessel> = new Map();
  let struck = 0;
  const live = (now: number): readonly Strike[] => strikes.filter(({ since }) => now - since < THRUST.lasts);
  const withinMost = (all: readonly Strike[], source: string): readonly Strike[] => {
    const surplus = all.filter((strike) => strike.source === source).length - THRUST.most;
    const oldest = surplus > 0 ? all.find((strike) => strike.source === source) : undefined;
    return oldest ? all.filter((strike) => strike !== oldest) : all;
  };
  return {
    step: ({ source, pose, nozzle, thrust, steer, fastest, velocity, share = 1 }, ground, now, seconds) => {
      const before = vessels.get(source);
      const isSame = before !== undefined && now - before.seen < THRUST.beat * THRUST.joinsWithin && distanceBetween(before.at, pose.at) < THRUST.strays;
      const eases = 1 - Math.exp(-THRUST.eases * seconds);
      const moves = velocity ?? (isSame ? mix(before.moves, scale(sub(pose.at, before.at), 1 / seconds), eases) : STILL);
      const hastens = isSame ? mix(before.hastens, scale(sub(moves, before.moves), 1 / seconds), eases) : STILL;
      const up = normalize(pose.at);
      const { fore, upright, back: along, right, slip } = headingOf(pose.turn, moves, up);
      const from = add(pose.at, rotateByQuaternion(pose.turn, [nozzle.at[0] * fore, nozzle.at[1], nozzle.at[2] * fore]));
      const eased = isSame ? before.thrust + (thrust - before.thrust) * eases : 0;
      const last = isSame ? before.last : null;
      const isDue = !last || now - last.since >= THRUST.beat - seconds / 2;
      let strike: Strike | null = null;
      const beneath = surfaceBelow(ground, from, () => asMatter({}));
      const gap = Math.max(0, length(from) - beneath.radius);
      const pace = paceOf(length(moves), fastest);
      const [force, spread] = [upright * forceOver(eased, pace, gap), spreadOver(nozzle, pace, gap)];
      if (isDue) {
        if (gap < THRUST.reaches) {
          const over = add(from, scale(along, THRUST.slants * gap * eased));
          const { radius, ...here } = surfaceBelow(ground, over, reads);
          const normal = normalAt(ground, over, along, radius);
          strike = { source, since: now, from, at: scale(normalize(over), radius), normal, pull: gravityOf(ground, over), along, velocity: moves, force, wings: wingsOf(length(hastens), leanOver(right, normal), slip), steer, share, gap, spread, ...here, joined: last !== null, number: struck };
          struck += 1;
          strikes = withinMost([...live(now), strike], source);
        }
      }
      vessels = new Map([...[...vessels].filter(([, { seen }]) => now - seen < THRUST.lasts), [source, { at: pose.at, moves, hastens, thrust: eased, seen: now, last: isDue ? strike : last, drag: beneath.matter.water ? null : trackUnder(scale(up, beneath.radius), force, spread, gap) }]]);
      return strike;
    },
    strikes: (now) => {
      if (strikes.length > 0) strikes = live(now);
      return strikes;
    },
    drags: (source, now) => {
      const vessel = vessels.get(source);
      return vessel?.drag && now - vessel.seen < THRUST.beat ? [vessel.drag] : [];
    },
    keep: () => {
      const then = { strikes, vessels, struck };
      return () => {
        ({ strikes, vessels, struck } = then);
      };
    },
  };
}
