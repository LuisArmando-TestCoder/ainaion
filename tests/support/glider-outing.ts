/** @central A small world for trying the staff glider: a mesa with a level top, open ground far below it, and a staff planted on the top. */
import { readFileSync } from 'node:fs';
import { type BodyPose, JOINTS, SIDES } from '../../src/engine/body/anatomy.ts';
import { armExcess, armTurns } from '../../src/engine/body/arm-joints.ts';
import { JOINT_LIMITS, limitExcess } from '../../src/engine/body/joint-limits.ts';
import { FIGURE_VERTEX_BYTES, parseFigureMesh } from '../../src/engine/body/figure-mesh.ts';
import { DRAWN_BONES } from '../../src/engine/body/hand-rig.ts';
import { boneDualQuaternions, palmDrawn, skinVertex } from '../../src/engine/body/skinning.ts';
import { distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../../src/engine/math/vec3.ts';
import { createGliding, type Gliding, type GliderStage } from '../../src/engine/physics/gliding.ts';
import type { FlyerAsk } from '../../src/engine/physics/glider-flight.ts';
import { createSimulation, type Simulation } from '../../src/engine/physics/simulation.ts';
import type { Ground } from '../../src/engine/physics/walker.ts';
import { PLANET } from '../../src/engine/world/terrain-params.ts';

export const STEP = 1 / 60;
export const RADIUS: number = PLANET.radius;
export const UP: Vec3 = [0, 0, 1];
export const NORTH: Vec3 = [0, 1, 0];
const EDGE = 6;

export const mesa = (height: number, sea?: number): Ground => ({
  under: (direction) => ({ radius: RADIUS + (Math.hypot(direction[0], direction[1]) * RADIUS < EDGE && direction[2] > 0 ? height : 0) }),
  ...(sea === undefined ? {} : { sea }),
});

export interface Moment {
  readonly stage: GliderStage;
  readonly before: BodyPose;
  readonly after: BodyPose;
}

export interface Outing {
  readonly simulation: Simulation;
  readonly gliding: Gliding;
  readonly go: (seconds: number, asks?: { readonly forward?: number; readonly turn?: number; readonly flyer?: FlyerAsk }, each?: (moment: Moment) => void) => void;
  readonly until: (stage: GliderStage, asks?: { readonly forward?: number; readonly flyer?: FlyerAsk }, each?: (moment: Moment) => void, most?: number) => number;
}

export function outing(height = 40, ground: Ground = mesa(height)): Outing {
  const gliding = createGliding({ rock: 0, at: [0, 0, RADIUS + height], facing: NORTH });
  const simulation = createSimulation(ground, normalize([0.5, -2, RADIUS]), NORTH, undefined, undefined, undefined, gliding);
  const once = (asks: { readonly forward?: number; readonly turn?: number; readonly flyer?: FlyerAsk }, each?: (moment: Moment) => void): void => {
    const before = simulation.body();
    simulation.step({ forward: 0, turn: 0, ...asks }, STEP);
    each?.({ stage: gliding.stage(), before, after: simulation.body() });
  };
  return {
    simulation,
    gliding,
    go: (seconds, asks = {}, each) => {
      for (let t = 0; t < seconds; t += STEP) once(asks, each);
    },
    until: (stage, asks = {}, each, most = 60) => {
      let seconds = 0;
      while (gliding.stage() !== stage && seconds < most) {
        once(asks, each);
        seconds += STEP;
      }
      return seconds;
    },
  };
}

export function withWingsOpen(height?: number, ground?: Ground): Outing {
  const out = outing(height, ground);
  out.simulation.turnWings();
  out.until('open');
  return out;
}

export function flown(height?: number, ground?: Ground): Outing {
  const out = withWingsOpen(height, ground);
  out.until('flying', { forward: 3.3 }, undefined, 8);
  return out;
}

export const furthestJump = ({ before, after }: Moment): number => Math.max(...JOINTS.map((joint) => distanceBetween(sub(after[joint], after.pelvis), sub(before[joint], before.pelvis))));

const OF_AN_ARM = /^(shoulder|elbow|wrist)/;

export interface Forced {
  readonly joint: string;
  readonly degrees: number;
}

export function mostForced({ simulation }: Pick<Outing, 'simulation'>): Forced {
  const [pose, hands] = [simulation.body(), simulation.hands()];
  const trunk = JOINT_LIMITS.filter(({ pivot }) => !OF_AN_ARM.test(pivot)).map((limit) => ({ joint: limit.pivot as string, degrees: limitExcess(pose, limit) }));
  const arms = SIDES.map((side) => {
    const { turn, degrees } = armExcess(armTurns(pose, side, hands[side].held > 0.5 ? hands[side].palm : palmDrawn(pose, side)));
    return { joint: `${turn} of the arm ${side}`, degrees };
  });
  return [...trunk, ...arms].reduce((worst, next) => (next.degrees > worst.degrees ? next : worst));
}

const mesh = parseFigureMesh(new Uint8Array(readFileSync('assets/figure.bin')));

const skinOf = (names: RegExp) => Array.from({ length: mesh.vertexCount }, (_, v) => ({
  at: [mesh.positions[v * 3]!, mesh.positions[v * 3 + 1]!, mesh.positions[v * 3 + 2]!] as Vec3,
  bones: [...mesh.attributes.subarray(v * FIGURE_VERTEX_BYTES + 4, v * FIGURE_VERTEX_BYTES + 8)],
  weights: [...mesh.attributes.subarray(v * FIGURE_VERTEX_BYTES + 8, v * FIGURE_VERTEX_BYTES + 12)].map((weight) => weight / 255),
})).filter(({ bones }) => names.test(DRAWN_BONES[bones[0]!]!));

export const TRUNK_SKIN = skinOf(/^(pelvis|hips|spine|chest|neck|head|waist|belly)/);

export function closestToStaff(pose: BodyPose, skin: ReturnType<typeof skinOf>, from: Vec3, to: Vec3): number {
  const packed = boneDualQuaternions(pose);
  const along = sub(to, from);
  return Math.min(...skin.map(({ at, bones, weights }) => {
    const point = sub(skinVertex(packed, { bones, weights }, at), from);
    const share = Math.max(0, Math.min(1, dot(point, along) / dot(along, along)));
    return length(sub(point, scale(along, share)));
  }));
}
