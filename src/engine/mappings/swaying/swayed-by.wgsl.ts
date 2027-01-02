/** @central Where the wind carries a place on a plant, the same for the picture and for hands and feet: `swayedBy` is written once for the graphics card and once for the processor, from one table. A place moves only by what it `gives`, in metres, so wood that gives nothing stands still. The motion has three layers, like the layers of a texture: the slow swing of whole boughs, which everything on them shares, the quicker play of branches over it, and the trembling of twigs over that. A layer takes hold only where wood gives more than its `from`, and its beat comes from where the place rests, so neighbours move together and nothing is torn at a fork. Each layer dies down by itself once it would carry its wood less than a pixel (`stillMoves`), the small ones first, so the motion grows finer as the eye comes nearer and nothing jumps. Large plants swing slowly and small ones fast, as a pendulum does. */
import { add, cross, dot, scale, type Vec3 } from '../../math/vec3.ts';
import { f, vec3 } from '../../math/wgsl-values.ts';
import { pixelFrom } from '../geometry/stands-out.ts';
import { STILL_MOVES, stillMoves } from '../rigging/still-moves.ts';

export interface SwayLayer {
  readonly name: string;
  readonly like: string;
  readonly from: number;
  readonly to: number;
  readonly travels: number;
  readonly seenAs: number;
  readonly metres: number;
  readonly beats: number;
  readonly leans: number;
  readonly rocks: number;
  readonly strays: number;
  readonly lifts: number;
}

export const SWAY_LAYERS = [
  { name: 'bough', like: 'a whole bough that swings and comes back, with all it bears', from: 0, to: 4, travels: 4, seenAs: 0.3, metres: 9, beats: 1, leans: 0.7, rocks: 0.34, strays: 0.24, lifts: 0.3 },
  { name: 'branch', like: 'branches that nod each in their own time', from: 0.06, to: 0.5, travels: 0.17, seenAs: 0.12, metres: 2.6, beats: 2.3, leans: 0.15, rocks: 0.6, strays: 0.5, lifts: 0.5 },
  { name: 'twig', like: 'the trembling of the thinnest twigs', from: 0.14, to: 0.7, travels: 0.055, seenAs: 0.045, metres: 0.8, beats: 5.3, leans: 0, rocks: 0.6, strays: 0.7, lifts: 0.7 },
] as const satisfies readonly SwayLayer[];

export const SWAY_BEATS = { perSecond: 0.9, shortest: 0.15, strayed: [1.37, 1.9], lifted: [0.81, 4.1], own: 41, way: [0.62, 0.45, 0.64] } as const;

export interface Breeze {
  readonly toward: Vec3;
  readonly up: Vec3;
  readonly strength: number;
  readonly beat: number;
  readonly seen: Vec3;
}

const TURN = 2 * Math.PI;
const [GONE, WHOLE] = STILL_MOVES.settles;
const AXES = ['x', 'y', 'z'] as const;
const { strayed: [STRAYED, STRAYED_BY], lifted: [LIFTED, LIFTED_BY] } = SWAY_BEATS;

export const swayBeat = (seconds: number, tall: number, own: number): number => (seconds * TURN * SWAY_BEATS.perSecond) / Math.sqrt(Math.max(tall, SWAY_BEATS.shortest)) + own * SWAY_BEATS.own;

export const swaySeen = (strength: number, metresAway: number): Vec3 => SWAY_LAYERS.map(({ seenAs }) => stillMoves(seenAs * strength, metresAway)) as unknown as Vec3;

export const mostSwayed = (gives: number, strength: number): number => SWAY_LAYERS.reduce((most, { from, to, travels, leans, rocks, strays, lifts }) => most + travels * Math.min(1, Math.max(0, (gives - from) / (to - from))) * strength * Math.hypot(leans + rocks, strays, lifts), 0);

export function swayedBy(spot: Vec3, gives: number, { toward, up, strength, beat, seen }: Breeze): Vec3 {
  if (gives <= 0) return [0, 0, 0];
  const aside = cross(up, toward);
  return SWAY_LAYERS.reduce<Vec3>((moved, { from, to, travels, metres, beats, leans, rocks, strays, lifts }, layer) => {
    const reach = travels * Math.min(1, Math.max(0, (gives - from) / (to - from))) * strength * seen[layer]!;
    if (reach <= 0) return moved;
    const turn = beat * beats - (dot(spot, SWAY_BEATS.way) * TURN) / metres;
    const way = add(add(scale(toward, leans + rocks * Math.sin(turn)), scale(aside, strays * Math.sin(turn * STRAYED + STRAYED_BY))), scale(up, lifts * Math.sin(turn * LIFTED + LIFTED_BY)));
    return add(moved, scale(way, reach));
  }, [0, 0, 0]);
}

const layerWgsl = ({ from, to, travels, metres, beats, leans, rocks, strays, lifts }: SwayLayer, layer: number): string => `
  let reach${layer} = ${f(travels)} * clamp((gives - ${f(from)}) * ${f(1 / (to - from))}, 0.0, 1.0) * breeze.strength * breeze.seen.${AXES[layer]!};
  if (reach${layer} > 0.0) {
    let turn = breeze.beat * ${f(beats)} - along * ${f(TURN / metres)};
    moved += reach${layer} * (breeze.toward * (${f(leans)} + ${f(rocks)} * sin(turn)) + aside * ${f(strays)} * sin(turn * ${f(STRAYED)} + ${f(STRAYED_BY)}) + breeze.up * ${f(lifts)} * sin(turn * ${f(LIFTED)} + ${f(LIFTED_BY)}));
  }`;

export const SWAYING_WGSL = `
struct Breeze {
  toward: vec3f,
  strength: f32,
  up: vec3f,
  beat: f32,
  seen: vec3f,
}

fn swayBeat(seconds: f32, tall: f32, own: f32) -> f32 {
  return seconds * ${f(TURN * SWAY_BEATS.perSecond)} / sqrt(max(tall, ${f(SWAY_BEATS.shortest)})) + own * ${f(SWAY_BEATS.own)};
}

fn swaySeen(strength: f32, metresAway: f32) -> vec3f {
  return smoothstep(vec3f(${f(GONE)}), vec3f(${f(WHOLE)}), ${vec3(SWAY_LAYERS.map(({ seenAs }) => seenAs))} * strength / max(metresAway * ${pixelFrom(1).toFixed(6)}, 1e-6));
}

fn swayedBy(spot: vec3f, gives: f32, breeze: Breeze) -> vec3f {
  if (gives <= 0.0) {
    return vec3f(0.0);
  }
  let along = dot(spot, ${vec3([...SWAY_BEATS.way])});
  let aside = cross(breeze.up, breeze.toward);
  var moved = vec3f(0.0);${SWAY_LAYERS.map(layerWgsl).join('')}
  return moved;
}
`;

