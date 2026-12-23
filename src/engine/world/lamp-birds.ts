/** @central Lamp posts that are birds by day. As the sun comes up over a garden each post folds into a bird: the pole draws up into a tail, the cap parts into wings, a head comes out of the lamp, and the bird spirals away to circle over the garden. As the sun goes down it does the same in reverse and ends as the same post in the same place. The whole life is a function of the sun over the post, so nothing is stored and every view agrees. The circling counts from the local hour angle, which wraps at midnight, when every bird is a lamp. LAMP_BIRD_WGSL is the same pose for the GPU, held to this one by verify/lamp-bird-agreement.ts. */
import { smoothstep } from './noise.ts';
import type { Vec3 } from '../math/index.ts';

export const LAMP_BIRDS = {
  earliestFoldSun: -0.06,
  staggerSun: 0.06,
  foldSun: 0.05,
  departSun: 0.12,
  fewestHalfLoops: 32,
  moreHalfLoops: 16,
  nearestCircle: 3.5,
  widerCircle: 4.5,
  centreAway: 5,
  riseLeast: 2,
  riseMore: 4,
  swoopMetres: 0.6,
  bankRadians: 0.4,
  flapHertz: 2.6,
  flapRadians: 0.75,
  glideSeconds: 7,
  glideFlapShare: 0.12,
} as const;

type Triple = readonly [number, number, number];

export interface BirdPart {
  readonly half: Triple;
  readonly middle: Triple;
  readonly narrowsTowards: Triple;
  readonly narrowsTo: number;
  readonly flaps: number;
}

const WING_ROOT = 0.07;

export const BIRD_PIVOT_HEIGHT = 2.6;

export const LAMP_BIRD_PARTS: readonly BirdPart[] = [
  { half: [0.17, 0.018, 0.08], middle: [-0.34, 0.02, 0], narrowsTowards: [1, 0, 0], narrowsTo: 0.45, flaps: 0 },
  { half: [0.22, 0.09, 0.08], middle: [0, 0, 0], narrowsTowards: [-1, 0, 0], narrowsTo: 0.45, flaps: 0 },
  { half: [0.13, 0.015, 0.34], middle: [0.03, 0.05, -(WING_ROOT + 0.34)], narrowsTowards: [0, 0, -1], narrowsTo: 0.3, flaps: -1 },
  { half: [0.13, 0.015, 0.34], middle: [0.03, 0.05, WING_ROOT + 0.34], narrowsTowards: [0, 0, 1], narrowsTo: 0.3, flaps: 1 },
  { half: [0.085, 0.075, 0.065], middle: [0.27, 0.07, 0], narrowsTowards: [1, 0, 0], narrowsTo: 0.7, flaps: 0 },
  { half: [0.05, 0.02, 0.022], middle: [0.4, 0.06, 0], narrowsTowards: [1, 0, 0], narrowsTo: 0.2, flaps: 0 },
];

export interface LampBirdPose {
  readonly fold: number;
  readonly flight: number;
  readonly yaw: number;
  readonly offset: Vec3;
}

export function lampBirdPose(sun: Vec3, up: Vec3, turn: number, own: number): LampBirdPose {
  const B = LAMP_BIRDS;
  const elevation = sun[0] * up[0] + sun[1] * up[1] + sun[2] * up[2];
  const starts = B.earliestFoldSun + B.staggerSun * own;
  const fold = smoothstep(starts, starts + B.foldSun, elevation);
  const flight = smoothstep(starts + B.foldSun, starts + B.foldSun + B.departSun, elevation);
  const hourAngle = Math.atan2(up[0] * sun[2] - up[2] * sun[0], up[0] * sun[0] + up[2] * sun[2]);
  const second = (own * 7.31) % 1;
  const third = (own * 13.7) % 1;
  const way = second < 0.5 ? -1 : 1;
  const loops = 2 * Math.floor(B.fewestHalfLoops + B.moreHalfLoops * third);
  const sinceTurn = hourAngle < 0 ? hourAngle + Math.PI / 2 : hourAngle - Math.PI / 2;
  const yaw = turn + way * loops * sinceTurn * fold;
  const circle = B.nearestCircle + B.widerCircle * second;
  const aside = own * 2 * Math.PI;
  const rise = B.riseLeast + B.riseMore * third + B.swoopMetres * Math.sin(2 * yaw + aside);
  return {
    fold,
    flight,
    yaw,
    offset: [
      flight * (B.centreAway * Math.cos(aside) + way * circle * Math.sin(yaw)),
      flight * rise,
      flight * (B.centreAway * Math.sin(aside) - way * circle * Math.cos(yaw)),
    ],
  };
}

const f = (value: number): string => value.toFixed(5);

export const LAMP_BIRD_WGSL = `
struct LampBirdPose {
  fold: f32,
  flight: f32,
  yaw: f32,
  way: f32,
  offset: vec3f,
}

fn lampBirdPose(sun: vec3f, up: vec3f, turn: f32, own: f32) -> LampBirdPose {
  let elevation = dot(sun, up);
  let starts = ${f(LAMP_BIRDS.earliestFoldSun)} + ${f(LAMP_BIRDS.staggerSun)} * own;
  let folded = starts + ${f(LAMP_BIRDS.foldSun)};
  let fold = smoothstep(starts, folded, elevation);
  let flight = smoothstep(folded, folded + ${f(LAMP_BIRDS.departSun)}, elevation);
  let hourAngle = atan2(up.x * sun.z - up.z * sun.x, up.x * sun.x + up.z * sun.z);
  let second = fract(own * 7.31);
  let third = fract(own * 13.7);
  let way = select(1.0, -1.0, second < 0.5);
  let loops = 2.0 * floor(${f(LAMP_BIRDS.fewestHalfLoops)} + ${f(LAMP_BIRDS.moreHalfLoops)} * third);
  let sinceTurn = hourAngle + select(${f(-Math.PI / 2)}, ${f(Math.PI / 2)}, hourAngle < 0.0);
  let yaw = turn + way * loops * sinceTurn * fold;
  let circle = ${f(LAMP_BIRDS.nearestCircle)} + ${f(LAMP_BIRDS.widerCircle)} * second;
  let aside = own * ${f(2 * Math.PI)};
  let rise = ${f(LAMP_BIRDS.riseLeast)} + ${f(LAMP_BIRDS.riseMore)} * third + ${f(LAMP_BIRDS.swoopMetres)} * sin(2.0 * yaw + aside);
  let across = ${f(LAMP_BIRDS.centreAway)} * vec2f(cos(aside), sin(aside)) + way * circle * vec2f(sin(yaw), -cos(yaw));
  return LampBirdPose(fold, flight, yaw, way, flight * vec3f(across.x, rise, across.y));
}
`;
