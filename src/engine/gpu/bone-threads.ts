/** @central Which way the threads of a skin run, read from its bones. Every bone gives the way along itself, the way across the skin it carries, where it begins and how far that is from the root of its limb. Along and across are blended by the same weights that move the skin, so threads follow a bent feather without a seam. A bone that carries others of its own kind out sideways, as an arm does the feathers of a wing, takes the way they run. Works for any skin laid out as SKIN_VERTEX; `kinds` says which limbs are threaded, and `runsOn` which limb goes on from another as one length, as the flukes do from the spine. */
import { SKIN_VERTEX } from '../math/skinned-mesh.ts';
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';

export interface ThreadedBone {
  readonly parent: number;
  readonly limb: string;
  readonly at: Vec3;
}

export interface ThreadKinds {
  readonly threaded: readonly string[];
  readonly carries: Readonly<Record<string, string>>;
  readonly tip: string;
  readonly runsOn?: Readonly<Record<string, string>>;
}

export const isThreadedBy = (bones: readonly Pick<ThreadedBone, 'parent' | 'limb'>[], { threaded, tip }: ThreadKinds): readonly boolean[] =>
  bones.map(({ limb, parent }) => threaded.includes(limb) || (limb === tip && parent >= 0 && threaded.includes(bones[parent]!.limb)));

export const BONE_THREADS_FLOATS = 12;

export const boneThreadsWgsl = (bones: number): string => `
struct BoneThreads {
  begins: vec4f,
  along: vec4f,
  across: vec4f,
}

struct BoneThreadTable {
  each: array<BoneThreads, ${bones}>,
}

fn threadedShare(joints: vec4u, weights: vec4f) -> f32 {
  let each = vec4f(boneThreads.each[joints.x].along.w, boneThreads.each[joints.y].along.w, boneThreads.each[joints.z].along.w, boneThreads.each[joints.w].along.w);
  return dot(each, weights) / max(dot(weights, vec4f(1.0)), 1e-4);
}

fn threadsAt(rest: vec3f, height: f32, joints: vec4u, weights: vec4f) -> vec3f {
  var found = vec4f(0.0);
  for (var k = 0u; k < 4u; k++) {
    let bone = boneThreads.each[joints[k]];
    let off = rest - bone.begins.xyz * height;
    found += weights[k] * vec4f(dot(off, bone.across.xyz), bone.begins.w * height + dot(off, bone.along.xyz), bone.along.w, 1.0);
  }
  return found.xyz / max(found.w, 1e-4);
}
`;

const NONE: Vec3 = [0, 0, 0];
const UP: Vec3 = [0, 1, 0];
const FORWARD: Vec3 = [1, 0, 0];

const sum = (all: readonly Vec3[]): Vec3 => all.reduce(add, NONE);
const isSome = (way: Vec3): boolean => length(way) > 1e-6;

function waysAlong(bones: readonly ThreadedBone[], { carries, tip }: ThreadKinds): readonly Vec3[] {
  const children = bones.map((_, bone) => bones.flatMap((each, child) => (each.parent === bone ? [child] : [])));
  const toward = (bone: number, child: number): Vec3 => normalize(sub(bones[child]!.at, bones[bone]!.at));
  const wayOf = (bone: number): Vec3 => {
    const { limb, parent, at } = bones[bone]!;
    const carried = children[bone]!.filter((child) => bones[child]!.limb === carries[limb]);
    const further = children[bone]!.filter((child) => bones[child]!.limb === limb);
    if (carried.length > 0) return sum(carried.map(wayOf));
    if (carries[limb] !== undefined && further.length > 0) return sum(further.map(wayOf));
    const next = further.length > 0 ? further : children[bone]!.filter((child) => bones[child]!.limb === tip);
    if (next.length > 0) return sum(next.map((child) => toward(bone, child)));
    return parent < 0 ? FORWARD : sub(at, bones[parent]!.at);
  };
  return bones.map((_, bone) => wayOf(bone)).map((way) => (isSome(way) ? normalize(way) : FORWARD));
}

const besides = (along: Vec3): readonly [Vec3, Vec3] => {
  const first = normalize(cross(along, Math.abs(along[1]) < 0.9 ? UP : FORWARD));
  return [first, cross(along, first)];
};

function waysAcross(vertices: Uint8Array, along: readonly Vec3[]): readonly Vec3[] {
  const view = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength);
  const frames = along.map(besides);
  const doubled = along.map(() => ({ cos: 0, sin: 0 }));
  for (let start = 0; start < vertices.length; start += SKIN_VERTEX.bytes) {
    const facing = [0, 1, 2].map((axis) => view.getInt8(start + SKIN_VERTEX.normal + axis) / SKIN_VERTEX.normalScale) as unknown as Vec3;
    for (let slot = 0; slot < SKIN_VERTEX.influences; slot++) {
      const weight = vertices[start + SKIN_VERTEX.weights + slot]!;
      if (weight === 0) continue;
      const bone = vertices[start + SKIN_VERTEX.joints + slot]!;
      const [x, y] = frames[bone]!.map((way) => dot(facing, way)) as [number, number];
      doubled[bone]!.cos += weight * (x * x - y * y);
      doubled[bone]!.sin += weight * 2 * x * y;
    }
  }
  return frames.map(([first, second], bone) => {
    const faces = Math.atan2(doubled[bone]!.sin, doubled[bone]!.cos) / 2;
    return add(scale(first, -Math.sin(faces)), scale(second, Math.cos(faces)));
  });
}

export function boneThreads(bones: readonly ThreadedBone[], vertices: Uint8Array, kinds: ThreadKinds): Float32Array<ArrayBuffer> {
  const along = waysAlong(bones, kinds);
  const across = [...waysAcross(vertices, along)];
  const far: number[] = [];
  const isThreaded = isThreadedBy(bones, kinds);
  const data = new Float32Array(bones.length * BONE_THREADS_FLOATS);
  bones.forEach(({ at, parent, limb }, bone) => {
    const before = parent < 0 ? null : bones[parent]!;
    const goesOn = before !== null && (before.limb === limb || limb === kinds.tip || kinds.runsOn?.[limb] === before.limb);
    far[bone] = goesOn ? far[parent]! + dot(sub(at, before.at), along[parent]!) : 0;
    if (parent >= 0 && dot(across[bone]!, across[parent]!) < 0) across[bone] = scale(across[bone]!, -1);
    data.set([...at, far[bone]!, ...along[bone]!, isThreaded[bone] ? 1 : 0, ...across[bone]!, 0], bone * BONE_THREADS_FLOATS);
  });
  return data;
}
