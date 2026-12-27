/** @central How anything that grows moves, on any planet: it leans with the wind that blows over it, nods while it leans, steps aside for the being that walks through it, and makes room when it would stand between the eyes and the being. A `PlantGait` says how much of each a plant does. Whatever steps aside does so as one stem: the push is felt once, at the foot, and `bowAt` carries it up the plant, so its foot stays, everything at one height moves together and an upright stem never grows longer. The being and the eyes are handed over by the shader that asks, in whichever frame it works, so round ground and flat rooms can both use it. */
import { WIND_WAVES } from '../../world/wind-params.ts';
import { f } from './wgsl-values.ts';

export interface PlantGait {
  readonly leans: number;
  readonly nods: number;
  readonly nodsAt: number;
  readonly parts: number;
  readonly partsFrom: number;
  readonly partsWithin: number;
  readonly turnsOver: number;
  readonly feltFor: number;
}

export interface MakesRoom {
  readonly clearsBeing: number;
  readonly clearedBy: number;
  readonly goneByLens: number;
  readonly clearOfLens: number;
  readonly looksFor: number;
}

export const PLANT_GAITS = {
  blade: { leans: 1.9, nods: 0.22, nodsAt: 7, parts: 1.1, partsFrom: 0.1, partsWithin: 0.75, turnsOver: 0.001, feltFor: 2 },
  flower: { leans: 0.35, nods: 0.3, nodsAt: 3.4, parts: 0.9, partsFrom: 0.1, partsWithin: 0.6, turnsOver: 0.001, feltFor: 2 },
  frond: { leans: 0.35, nods: 0.3, nodsAt: 2.1, parts: 1.5, partsFrom: 0.3, partsWithin: 2.2, turnsOver: 0.001, feltFor: 4 },
  bush: { leans: 0.2, nods: 0.2, nodsAt: 2, parts: 0.7, partsFrom: 0.4, partsWithin: 1.9, turnsOver: 0.35, feltFor: 2.8 },
} as const satisfies Readonly<Record<string, PlantGait>>;

export const BOW = { stiffFoot: 0.35 } as const;

export interface Bow {
  readonly aside: number;
  readonly sinks: number;
}

export function bowAt(bend: number, metresUp: number): Bow {
  const limber = (metresUp * metresUp) / (metresUp + BOW.stiffFoot);
  const upright = 1 / Math.sqrt(1 + bend * bend);
  return { aside: bend * upright * limber, sinks: (1 - upright) * limber };
}

export const BOW_WGSL = `
fn bowAt(bend: vec3f, up: vec3f, metresUp: f32) -> vec3f {
  let limber = metresUp * metresUp / (metresUp + ${f(BOW.stiffFoot)});
  let upright = inverseSqrt(1.0 + dot(bend, bend));
  return (bend * upright - up * (1.0 - upright)) * limber;
}
`;

export const partingWgsl = ({ parts, partsFrom, partsWithin, turnsOver, feltFor }: PlantGait): string => `
fn tangentPart(v: vec3f, up: vec3f) -> vec3f {
  return v - up * dot(v, up);
}

fn partFrom(being: vec3f, root: vec3f, up: vec3f) -> vec3f {
  let offset = tangentPart(root - being, up);
  let away = length(offset);
  if (distance(root, being) > ${f(feltFor)}) {
    return vec3f(0.0);
  }
  return offset / max(away, ${f(turnsOver)}) * ${f(parts)} * (1.0 - smoothstep(${f(partsFrom)}, ${f(partsWithin)}, away));
}
`;

export const plantMotionWgsl = (gait: PlantGait): string => `
${partingWgsl(gait)}
fn leanInWind(flow: vec3f, seconds: f32, seed: f32, wave: f32) -> vec3f {
  let speed = length(flow);
  if (speed < 1e-3) {
    return vec3f(0.0);
  }
  let lean = windBend(speed) * (${f(WIND_WAVES.stills)} + ${f(WIND_WAVES.carries)} * wave);
  let nod = ${f(gait.nods)} * lean * sin(seconds * ${f(gait.nodsAt)} + seed * 40.0);
  return flow / speed * ${f(gait.leans)} * (lean + nod);
}
`;

export const makesRoomWgsl = ({ clearsBeing, clearedBy, goneByLens, clearOfLens, looksFor }: MakesRoom): string => `
fn roomLeftAt(root: vec3f, eye: vec3f, middle: vec3f) -> f32 {
  let being = middle - eye;
  let share = clamp(dot(root - eye, being) / max(dot(being, being), 1e-3), 0.0, 1.0);
  let aside = distance(root, eye + being * share);
  let clears = select(1.0, smoothstep(${f(clearsBeing)}, ${f(clearedBy)}, aside), share < 1.0 && dot(being, being) < ${f(looksFor ** 2)});
  return clears * smoothstep(${f(goneByLens)}, ${f(clearOfLens)}, distance(root, eye));
}
`;
