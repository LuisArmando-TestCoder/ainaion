import { cross, dot, normalize, sub, type Vec3 } from '../math/vec3.ts';
import { PARENT, type BodyPose, type Joint } from './anatomy.ts';
import { FIGURE_BONES, FIGURE_REST } from './figure-rig.ts';
import { frameOf, orthogonalTo, type FrameName } from './frames.ts';

const PELVIS_BONES: ReadonlySet<Joint> = new Set(['belly', 'hipL', 'kneeL', 'ankleL', 'toeL', 'hipR', 'kneeR', 'ankleR', 'toeR']);
const PARALLEL = 0.8;

export const MATRIX_FLOATS = 16;

type Basis = readonly [Vec3, Vec3, Vec3];

function parentOf(child: Joint): Joint {
  return PARENT[child]!;
}

function frameFor(child: Joint): FrameName {
  return PELVIS_BONES.has(child) ? 'pelvis' : 'chest';
}

function referenceAxis(pose: BodyPose, child: Joint, useUp: boolean): Vec3 {
  const frame = frameOf(pose, frameFor(child));
  return useUp ? frame.up : frame.right;
}

const USES_UP: ReadonlyMap<Joint, boolean> = new Map(
  FIGURE_BONES.map((child) => {
    const along = normalize(sub(FIGURE_REST[child], FIGURE_REST[parentOf(child)]));
    return [child, Math.abs(dot(along, frameOf(FIGURE_REST, frameFor(child)).right)) > PARALLEL];
  }),
);

function boneBasis(pose: BodyPose, child: Joint): Basis {
  const along = normalize(sub(pose[child], pose[parentOf(child)]));
  const side = normalize(orthogonalTo(referenceAxis(pose, child, USES_UP.get(child)!), along));
  return [along, side, cross(along, side)];
}

function rotationBetween(rest: Basis, current: Basis): number[] {
  const m: number[] = [];
  for (let column = 0; column < 3; column++) {
    for (let row = 0; row < 3; row++) {
      m.push(current[0][row]! * rest[0][column]! + current[1][row]! * rest[1][column]! + current[2][row]! * rest[2][column]!);
    }
  }
  return m;
}

function apply(rotation: readonly number[], v: Vec3): Vec3 {
  return [
    rotation[0]! * v[0] + rotation[3]! * v[1] + rotation[6]! * v[2],
    rotation[1]! * v[0] + rotation[4]! * v[1] + rotation[7]! * v[2],
    rotation[2]! * v[0] + rotation[5]! * v[1] + rotation[8]! * v[2],
  ];
}

const REST_BASES = new Map(FIGURE_BONES.map((child) => [child, boneBasis(FIGURE_REST, child)]));

export function boneMatrices(pose: BodyPose, target: Float32Array = new Float32Array(FIGURE_BONES.length * MATRIX_FLOATS)): Float32Array {
  FIGURE_BONES.forEach((child, index) => {
    const rotation = rotationBetween(REST_BASES.get(child)!, boneBasis(pose, child));
    const start = pose[parentOf(child)];
    const moved = apply(rotation, FIGURE_REST[parentOf(child)]);
    const translation = sub(start, moved);
    target.set([rotation[0]!, rotation[1]!, rotation[2]!, 0, rotation[3]!, rotation[4]!, rotation[5]!, 0, rotation[6]!, rotation[7]!, rotation[8]!, 0, ...translation, 1], index * MATRIX_FLOATS);
  });
  return target;
}

export function skinPoint(matrices: Float32Array, bone: number, point: Vec3): Vec3 {
  const m = matrices.subarray(bone * MATRIX_FLOATS, bone * MATRIX_FLOATS + MATRIX_FLOATS);
  return [
    m[0]! * point[0] + m[4]! * point[1] + m[8]! * point[2] + m[12]!,
    m[1]! * point[0] + m[5]! * point[1] + m[9]! * point[2] + m[13]!,
    m[2]! * point[0] + m[6]! * point[1] + m[10]! * point[2] + m[14]!,
  ];
}
