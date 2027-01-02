/** @central What a thrust does to whatever lies under it, the one emitter for every vessel and every ground, with water as one more of them. A vessel hands over a `ThrustSource` each step; at a steady beat the emitter looks where the jet meets the surface and leaves a `Strike`: where the nozzle was, where the jet lands, how hard, and which matter lies there by its shares and its place. Nothing else is remembered. Whoever draws or sounds it works everything out from a strike and its age, so slow motion glides, and because a moving source strikes at a steady beat, rings that spread from the strikes bunch up ahead and stretch out behind by themselves. Strikes come oldest first; one that carries on from the one before it in the same run is `joined`. How hard it strikes and how wide, `force` and `spread`, both follow one smoothstep from rest to the `fastest` of the vessel, the curve its own speed runs on; `paceOf` is the one place that says so, and every ground and the water follow it. What flies up stands in two `wings`, one at each side of the way, and both are 1 high while the vessel runs straight. Turning to one side lowers the wing of that side along a logarithm and raises the other along an exponential, up to a limit, from how far the vessel leans and slips, and both are read from how it stands over the ground and where it goes, so whoever is seen to lean has wings that agree, whether here or far over the line. A vessel that stands on its side strikes nothing. Each vessel keeps its own `most` strikes, and a strike carries the `share` of the matter its vessel may throw: the nearest `crowd` of other people's vessels split theirs, and one that strikes already keeps its turn until another is clearly nearer, so ten riders cost what two do. A vessel that glides without thrust still strikes, with no force. Nobody riding means no work at all. */
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import type { Pose } from '../math/pose.ts';
import type { Restore } from '../math/restore.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { type Place, PLACELESS } from '../mappings/places/index.ts';
import { HOVERBOARD } from '../world/hoverboard.ts';
import { asMatter, type MatterHere, type MatterShares, mattersIn } from '../world/grounds.ts';
import { PURE } from '../world/ground-kind.ts';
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
  soaksWithin: 0.12,
  joinsWithin: 1.5,
  strays: 4,
  upright: 0.6,
  crowd: { nearest: 3, within: 120, shares: 1, keeps: 0.7 },
  feels: 0.5,
  steepest: 0.4,
  wings: { slips: 0.5, slipsFrom: 1, widest: 0.9, lowest: 0.12, highest: 2.8, drops: 0.15 },
  track: { wide: 0.7, deep: 0.032 },
} as const;

export const BOARD_NOZZLE: Nozzle = HOVERBOARD.nozzle;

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
  const flowing = ground.flowAt?.(over);
  const sea = ground.isOpenAir?.(over) === false ? -Infinity : (ground.sea ?? -Infinity);
  const level = Math.max(flowing?.radius ?? -Infinity, sea);
  const wet = smoothstep(0, THRUST.soaksWithin, level - floor);
  if (wet === 1) return { matter: { water: 1 }, place: PLACELESS, radius: level, flow: flowing?.runs ?? STILL };
  const dry = reads?.(scale(up, floor)) ?? asMatter(ground.mixAt?.(up) ?? PURE[UNKNOWN_GROUND]);
  if (wet === 0) return { ...dry, radius: floor, flow: STILL };
  const shares = Object.fromEntries(mattersIn(dry.matter).map(([name, share]) => [name, share * (1 - wet)]));
  return { matter: { ...shares, water: wet }, place: dry.place, radius: level, flow: flowing?.runs ?? STILL };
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

export function wingsOf(lean: number, slip: number): Wings {
  const { slips, widest, lowest, highest, drops } = THRUST.wings;
  const turned = lean + slips * slip;
  const far = Math.min(widest, Math.abs(turned));
  const inner = 1 - (1 - lowest) * (Math.log1p(far / drops) / Math.log1p(widest / drops));
  const outer = Math.exp((Math.log(highest) * far) / widest);
  return turned > 0 ? { left: outer, right: inner } : { left: inner, right: outer };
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
          strike = { source, since: now, from, at: scale(normalize(over), radius), normal, pull: gravityOf(ground, over), along, velocity: moves, force, wings: wingsOf(leanOver(right, normal), slip), steer, share, gap, spread, ...here, joined: last !== null, number: struck };
          struck += 1;
          strikes = withinMost([...live(now), strike], source);
        }
      }
      vessels = new Map([...[...vessels].filter(([, { seen }]) => now - seen < THRUST.lasts), [source, { at: pose.at, moves, thrust: eased, seen: now, last: isDue ? strike : last, drag: beneath.matter.water ? null : trackUnder(scale(up, beneath.radius), force, spread, gap) }]]);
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
