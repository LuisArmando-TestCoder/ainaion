/** @central Reads assets/wendigo.bin and answers for its skeleton: how a motion stands at any share of its cycle, how poses blend, and where every bone is. Model space has the soles at height zero, y up, and the face towards +z, in metres. */
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { blendedTurn, joined } from '../math/quaternion.ts';
import { add, scale, type Vec3 } from '../math/vec3.ts';

export const WENDIGO_MOTIONS = ['sad', 'sneaky', 'rise'] as const;
export type WendigoMotion = (typeof WENDIGO_MOTIONS)[number];

export interface RigPose {
  readonly hips: Vec3;
  readonly turns: readonly Quaternion[];
}

export interface Motion {
  readonly poses: readonly RigPose[];
  readonly contacts: readonly (readonly [left: number, right: number])[];
  readonly travelled: number;
  readonly seconds: number;
  readonly repeats: boolean;
}

export interface Skeleton {
  readonly names: readonly string[];
  readonly parents: readonly number[];
  readonly lengths: readonly Vec3[];
  readonly bindTurns: readonly Quaternion[];
  readonly bindPlaces: readonly Vec3[];
}

export interface WendigoAsset {
  readonly skeleton: Skeleton;
  readonly motions: Readonly<Record<WendigoMotion, Motion>>;
  readonly vertices: Uint8Array;
  readonly indices: Uint16Array;
  readonly colour: Uint8Array;
  readonly relief: Uint8Array;
}

export interface PlacedBones {
  readonly turns: Quaternion[];
  readonly places: Vec3[];
}

interface Header {
  readonly names: readonly string[];
  readonly parents: readonly number[];
  readonly motions: Readonly<Record<WendigoMotion, { readonly samples: number; readonly travelled: number; readonly seconds: number }>>;
  readonly blocks: Readonly<Record<string, readonly [start: number, length: number]>>;
}

const TURN_SCALE = 1 / 32767;

function chunked<T>(values: ArrayLike<number>, width: number, by = 1): T[] {
  return Array.from({ length: values.length / width }, (_, row) => Array.from({ length: width }, (_, column) => values[row * width + column]! * by) as unknown as T);
}

export function parseWendigo(bytes: Uint8Array): WendigoAsset {
  const buffer = bytes.slice().buffer;
  const headerLength = new Uint32Array(buffer, 0, 1)[0]!;
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength))) as Header;
  const block = (name: string): readonly [ArrayBuffer, number, number] => {
    const [start, length] = header.blocks[name]!;
    return [buffer, 4 + headerLength + start, length];
  };
  const raw = (name: string): Uint8Array => new Uint8Array(...block(name));
  const floats = (name: string): Float32Array => {
    const [whole, start, length] = block(name);
    return new Float32Array(whole, start, length / 4);
  };
  const shorts = (name: string): Int16Array => {
    const [whole, start, length] = block(name);
    return new Int16Array(whole, start, length / 2);
  };
  const motionOf = (name: WendigoMotion): Motion => {
    const { travelled, seconds, samples } = header.motions[name];
    const turns = chunked<Quaternion>(shorts(`${name}Turns`), 4, TURN_SCALE);
    const hips = chunked<Vec3>(floats(`${name}Hips`), 3);
    const bones = header.names.length;
    const poses = Array.from({ length: samples }, (_, sample) => ({ hips: hips[sample]!, turns: turns.slice(sample * bones, (sample + 1) * bones) }));
    return { poses, contacts: chunked(raw(`${name}Contacts`), 2), travelled, seconds, repeats: travelled > 0 };
  };
  const [indexBuffer, indexStart, indexLength] = block('indices');
  return {
    skeleton: { names: header.names, parents: header.parents, lengths: chunked(floats('lengths'), 3), bindTurns: chunked(floats('bindTurns'), 4), bindPlaces: chunked(floats('bindPlaces'), 3) },
    motions: { sad: motionOf('sad'), sneaky: motionOf('sneaky'), rise: motionOf('rise') },
    vertices: raw('vertices'),
    indices: new Uint16Array(indexBuffer, indexStart, indexLength / 2),
    colour: raw('colour'),
    relief: raw('relief'),
  };
}

export function blendedPose(poses: readonly RigPose[], weights: readonly number[]): RigPose {
  if (poses.length === 1) return poses[0]!;
  const hips = poses.reduce<Vec3>((sum, pose, index) => add(sum, scale(pose.hips, weights[index]!)), [0, 0, 0]);
  return { hips, turns: poses[0]!.turns.map((_, bone) => blendedTurn(poses.map((pose) => pose.turns[bone]!), weights)) };
}

function samplesAround(motion: Motion, share: number): readonly [low: number, high: number, between: number] {
  const count = motion.poses.length;
  const at = motion.repeats ? (((share % 1) + 1) % 1) * count : Math.max(0, Math.min(1, share)) * (count - 1);
  const low = Math.min(count - 1, Math.floor(at));
  return [low, motion.repeats ? (low + 1) % count : Math.min(count - 1, low + 1), at - low];
}

export function poseAt(motion: Motion, share: number): RigPose {
  const [low, high, between] = samplesAround(motion, share);
  return blendedPose([motion.poses[low]!, motion.poses[high]!], [1 - between, between]);
}

export function contactAt(motion: Motion, share: number, side: 0 | 1): number {
  const [low, high, between] = samplesAround(motion, share);
  return motion.contacts[low]![side] * (1 - between) + motion.contacts[high]![side] * between;
}

export function placedFrom(skeleton: Skeleton, bones: PlacedBones, turns: readonly Quaternion[], bone: number): void {
  const parent = skeleton.parents[bone]!;
  bones.turns[bone] = joined(bones.turns[parent]!, turns[bone]!);
  bones.places[bone] = add(bones.places[parent]!, rotateByQuaternion(bones.turns[parent]!, skeleton.lengths[bone]!));
}

export function placedBones(skeleton: Skeleton, pose: RigPose): PlacedBones {
  const bones: PlacedBones = { turns: [pose.turns[0]!], places: [pose.hips] };
  for (let bone = 1; bone < skeleton.names.length; bone++) placedFrom(skeleton, bones, pose.turns, bone);
  return bones;
}

export function boneNamed(skeleton: Skeleton, name: string): number {
  const bone = skeleton.names.indexOf(name);
  if (bone < 0) throw new Error(`the skeleton has no bone called ${name}`);
  return bone;
}
