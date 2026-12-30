/** @central The walk of everybody who plays, baked for whoever is far away: both bodies, simplified, through one round of steps at each of the speeds of PEOPLE_MOTION, all in the sheet of the players. `likenessOf` finds the baked moment that a pose comes nearest to and says how many metres its worst joint is off, so whoever asks can tell whether the difference shows from where they look. The place it gives is the ground under the person. */
import { JOINTS, type BodyPose } from '../body/anatomy.ts';
import { BODY_NAMES, type BodyName } from '../body/bodies.ts';
import type { FigureMesh } from '../body/figure-mesh.ts';
import { EASY_HANDS } from '../body/hands.ts';
import { type PlainFigure, plainFigurePatiently } from '../body/plain-figure.ts';
import { skinNormal, skinVertex } from '../body/skinning.ts';
import { laidOn, type Tailored } from '../body/wardrobe.ts';
import { bakedPatiently, laidInOrder, type LaidMotion, type Motion, type MotionSheet } from '../math/baked-motion.ts';
import type { Patient } from '../math/patience.ts';
import { add, cross, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { targetPose } from './gait.ts';

export const PEOPLE_MOTION = { cornerMetres: 0.045, moments: 24, speeds: [0, 0.8, 1.6, 2.4, 3.2, 4] } as const;

export const PLAIN_VERTEX_BYTES = 16;

export interface PlainRun {
  readonly firstCorner: number;
  readonly firstIndex: number;
  readonly indexCount: number;
}

export interface Likeness {
  readonly turn: number;
  readonly mood: number;
  readonly at: Vec3;
  readonly ahead: Vec3;
  readonly metresOff: number;
}

export type Walks = Readonly<Record<BodyName, readonly (readonly BodyPose[])[]>>;

export interface BakedSteps {
  readonly walks: Walks;
  readonly sheet: MotionSheet;
  readonly motion: LaidMotion;
  readonly vertices: Uint8Array<ArrayBuffer>;
  readonly indices: Uint32Array<ArrayBuffer>;
  readonly runs: Readonly<Record<BodyName, PlainRun>>;
}

export interface PeopleMotion extends BakedSteps {
  readonly likenessOf: (body: BodyName, pose: BodyPose, forward: Vec3) => Likeness;
}

type Bodies = Readonly<Record<BodyName, FigureMesh>>;
type Wardrobe = Readonly<Record<BodyName, Tailored>>;

const { moments: MOMENTS, speeds: SPEEDS } = PEOPLE_MOTION;
const POSE_FLOATS = JOINTS.length * 3;

function* walksPatiently(wardrobe: Wardrobe): Patient<Walks> {
  const walks: Record<BodyName, BodyPose[][]> = { female: [], male: [] };
  for (const body of BODY_NAMES) {
    for (const speed of SPEEDS) {
      const round: BodyPose[] = [];
      for (let moment = 0; moment < MOMENTS; moment++) {
        round.push(laidOn(wardrobe[body], targetPose(moment / MOMENTS, speed), EASY_HANDS, 0));
        yield;
      }
      walks[body].push(round);
    }
  }
  return walks;
}

function motionOf(figures: Readonly<Record<BodyName, PlainFigure>>, wardrobe: Wardrobe, walks: Walks): Motion {
  const corners = BODY_NAMES.flatMap((body) => figures[body].corners.map((corner) => ({ ...corner, body })));
  return {
    corners: corners.length,
    moments: MOMENTS,
    moods: SPEEDS.length,
    poseAt: (turn, mood) => {
      const bones = Object.fromEntries(BODY_NAMES.map((body) => [body, wardrobe[body].skinning.boneDualQuaternions(walks[body][Math.round(mood * (SPEEDS.length - 1))]![Math.round(turn * MOMENTS)]!)])) as Record<BodyName, Float32Array>;
      return (index) => {
        const { body, influence, place, normal } = corners[index]!;
        return { place: skinVertex(bones[body], influence, place), normal: skinNormal(bones[body], influence, normal) };
      };
    },
  };
}

function packed(figures: Readonly<Record<BodyName, PlainFigure>>): Pick<BakedSteps, 'vertices' | 'indices' | 'runs'> {
  const corners = BODY_NAMES.flatMap((body) => figures[body].corners);
  const vertices = new Uint8Array(corners.length * PLAIN_VERTEX_BYTES);
  const places = new Float32Array(vertices.buffer);
  corners.forEach(({ place, colour }, index) => {
    places.set(place, (index * PLAIN_VERTEX_BYTES) / 4);
    vertices.set(colour, index * PLAIN_VERTEX_BYTES + 12);
  });
  const { female, male } = figures;
  return {
    vertices,
    indices: Uint32Array.from([...female.triangles, ...male.triangles]),
    runs: {
      female: { firstCorner: 0, firstIndex: 0, indexCount: female.triangles.length },
      male: { firstCorner: female.corners.length, firstIndex: female.triangles.length, indexCount: male.triangles.length },
    },
  };
}

const flattened = (pose: BodyPose, seen: (joint: Vec3) => Vec3): Float32Array => Float32Array.from(JOINTS.flatMap((joint) => seen(pose[joint])));

function apart(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let index = 0; index < POSE_FLOATS; index++) sum += (a[index]! - b[index]!) ** 2;
  return sum;
}

function shareToward(pose: Float32Array, from: Float32Array, to: Float32Array): number {
  let [along, whole] = [0, 0];
  for (let index = 0; index < POSE_FLOATS; index++) {
    const step = to[index]! - from[index]!;
    along += (pose[index]! - from[index]!) * step;
    whole += step * step;
  }
  return whole > 0 ? Math.max(0, Math.min(1, along / whole)) : 0;
}

const between = (from: Float32Array, to: Float32Array, share: number): Float32Array => from.map((value, index) => value + (to[index]! - value) * share);

const worstJoint = (a: Float32Array, b: Float32Array): number => Math.max(...JOINTS.map((_, joint) => Math.hypot(a[joint * 3]! - b[joint * 3]!, a[joint * 3 + 1]! - b[joint * 3 + 1]!, a[joint * 3 + 2]! - b[joint * 3 + 2]!)));

interface Match {
  readonly pose: Float32Array;
  readonly off: number;
  readonly step: number;
}

function createLikeness(walks: Walks): PeopleMotion['likenessOf'] {
  const moodAt = (mood: number): number => mood / (SPEEDS.length - 1);
  const known = Object.fromEntries(BODY_NAMES.map((body) => [body, walks[body].map((round) => round.map((pose) => ({ height: pose.pelvis, joints: flattened(pose, (joint) => sub(joint, pose.pelvis)) })))])) as Record<BodyName, { readonly height: Vec3; readonly joints: Float32Array }[][]>;
  const nearer = (pose: Float32Array, from: Float32Array, ways: readonly (readonly [step: number, to: Float32Array])[]): Match => ways.reduce<Match>((best, [step, to]) => {
    const share = shareToward(pose, from, to);
    const reached = between(from, to, share);
    const off = apart(pose, reached);
    return off < best.off ? { pose: reached, off, step: step * share } : best;
  }, { pose: from, off: apart(pose, from), step: 0 });
  return (body, pose, forward) => {
    const { pelvis } = pose;
    const up = normalize(pelvis);
    const ahead = normalize(tangentPart(forward, up));
    const right = cross(up, ahead);
    const seen = flattened(pose, (joint) => {
      const off = sub(joint, pelvis);
      return [dot(off, right), dot(off, up), dot(off, ahead)];
    });
    const baked = known[body];
    let [mood, moment, least] = [0, 0, Infinity];
    baked.forEach((round, atMood) => round.forEach(({ joints }, atMoment) => {
      const off = apart(seen, joints);
      if (off < least) [mood, moment, least] = [atMood, atMoment, off];
    }));
    const at = (row: number, turn: number) => baked[row]![(turn + MOMENTS) % MOMENTS]!;
    const inTime = nearer(seen, at(mood, moment).joints, [-1, 1].map((step) => [step, at(mood, moment + step).joints]));
    const toward = Math.sign(inTime.step);
    const alongRow = (row: number): Float32Array => between(at(row, moment).joints, at(row, moment + toward).joints, Math.abs(inTime.step));
    const inMood = nearer(seen, inTime.pose, [-1, 1].filter((step) => baked[mood + step]).map((step) => [step, alongRow(mood + step)]));
    const stands = (row: number): Vec3 => add(scale(at(row, moment).height, 1 - Math.abs(inTime.step)), scale(at(row, moment + toward).height, Math.abs(inTime.step)));
    const share = Math.abs(inMood.step);
    const [x, y, z] = share > 0 ? add(scale(stands(mood), 1 - share), scale(stands(mood + Math.sign(inMood.step)), share)) : stands(mood);
    return {
      turn: (moment + inTime.step + MOMENTS) / MOMENTS,
      mood: moodAt(mood + inMood.step),
      at: sub(pelvis, add(add(scale(right, x), scale(up, y)), scale(ahead, z))),
      ahead,
      metresOff: worstJoint(seen, inMood.pose),
    };
  };
}

export function* bakedStepsPatiently(meshes: Bodies, wardrobe: Wardrobe): Patient<BakedSteps> {
  const female = yield* plainFigurePatiently(meshes.female, PEOPLE_MOTION.cornerMetres);
  const male = yield* plainFigurePatiently(meshes.male, PEOPLE_MOTION.cornerMetres);
  const figures = { female, male };
  const walks = yield* walksPatiently(wardrobe);
  const people = motionOf(figures, wardrobe, walks);
  yield;
  const sheet = yield* bakedPatiently('players', [people]);
  return { sheet, motion: laidInOrder({ people }).people, ...packed(figures), walks };
}

export const peopleMotionOf = (steps: BakedSteps): PeopleMotion => ({ ...steps, likenessOf: createLikeness(steps.walks) });
