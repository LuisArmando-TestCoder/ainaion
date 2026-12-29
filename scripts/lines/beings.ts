/** @central The living meshes of the world as low-poly forms in motion: the being in any pose and in either of its bodies, the Wendigo, the white giant and the space whale. Each is simplified from the very mesh the world draws, and moved by the very code that moves it there. */
import { readFileSync } from 'node:fs';
import { acrobatic, anglesOf, type FallShapeName, type Feat, shapedBody, FLAT_GROUND, glidingStance, reachedPose, slidden, targetPose } from '../../src/engine/anim/index.ts';
import { BODIES, type BodyName, type BodyPose, createFitting, createSkinning, DRAWN_BONES, FIGURE_VERTEX_BYTES, FIRST_BODY, parseFigureMesh, skinVertex, type Touching } from '../../src/engine/body/index.ts';
import { createGiantBody } from '../../src/engine/life/giant/body.ts';
import { frameTurn, type GiantTerrain } from '../../src/engine/life/giant/gait.ts';
import { strideMetres, GIANT } from '../../src/engine/life/giant/plan.ts';
import { parseGiant } from '../../src/engine/life/giant/rig.ts';
import type { Route } from '../../src/engine/life/giant/route.ts';
import { boneNamed, parseWendigo, placedBones, poseAt } from '../../src/engine/life/wendigo-rig.ts';
import { type Quaternion, rotateByQuaternion } from '../../src/engine/math/dual-quaternion.ts';
import { joined as turnsJoined, turnAbout } from '../../src/engine/math/quaternion.ts';
import { add, scale, sub, type Vec3 } from '../../src/engine/math/vec3.ts';
import { barGrip, carriedBy, parseWhale, strokesOf, swumBones, WHALE_SWIM, WHALES } from '../../src/engine/world/index.ts';
import { type Form, round, strided, welded, withCreases } from './form.ts';
import { simplified } from './simplify.ts';

const EVEN_GROUND = 9000;

type Carry = (bone: number, point: Vec3) => Vec3;

const inverse = ([x, y, z, w]: Quaternion): Quaternion => [-x, -y, -z, w];
const conjugated = (turn: Quaternion, point: Vec3): Vec3 => rotateByQuaternion(inverse(turn), point);

interface Skin {
  readonly form: Form;
  readonly bonesOf: (corner: number) => readonly (readonly [bone: number, weight: number])[];
}

function skinOf(points: readonly Vec3[], indices: ArrayLike<number>, bytes: Uint8Array, stride: number, jointsAt: number, target: number): Skin {
  const mesh = welded(points, indices);
  const low = simplified(mesh, target);
  const source = low.kept.map((corner) => mesh.first[corner]!);
  const bonesOf = (corner: number): readonly (readonly [number, number])[] => {
    const at = source[corner]! * stride + jointsAt;
    return [0, 1, 2, 3].map((slot) => [bytes[at + slot]!, bytes[at + 4 + slot]! / 255] as const).filter(([, weight]) => weight > 0);
  };
  return { form: withCreases(low), bonesOf };
}

function swung({ form, bonesOf }: Skin, carries: readonly Carry[]): Form {
  const points = form.frames[0]!;
  const held = points.map((_, corner) => bonesOf(corner));
  return { ...form, frames: carries.map((carry) => points.map((point, corner) => held[corner]!.reduce<Vec3>((sum, [bone, weight]) => add(sum, scale(carry(bone, point), weight)), [0, 0, 0]))) };
}

const drawnBody = (name: BodyName, path: string) => {
  const figure = parseFigureMesh(new Uint8Array(readFileSync(path)));
  return { figure, points: strided(figure.positions, 3), fit: createFitting(BODIES[name]), skinning: createSkinning(BODIES[name]) };
};
const DRAWN_BODIES = { female: drawnBody('female', 'assets/figure-female.bin'), male: drawnBody('male', 'assets/figure.bin') } as const satisfies Record<BodyName, unknown>;
const ON_FEET: Touching = { hands: { L: 0, R: 0 }, feet: 1 };
const BY_HANDS: Touching = { hands: { L: 1, R: 1 }, feet: 0 };
const IN_THE_AIR: Touching = { hands: { L: 1, R: 1 }, feet: 0 };
const figureSkins = new Map<string, Skin>();

function figureSkin(target: number, part = '', body: BodyName = FIRST_BODY): Skin {
  const { figure, points } = DRAWN_BODIES[body];
  const key = `${body} ${target}${part}`;
  const known = figureSkins.get(key);
  if (known) return known;
  const names = new RegExp(part);
  const mainBone = (vertex: number): string => String(DRAWN_BONES[figure.attributes[vertex * FIGURE_VERTEX_BYTES + 4]!]);
  const faces = Array.from({ length: figure.indexCount / 3 }, (_, face) => [0, 1, 2].map((corner) => figure.indices[face * 3 + corner]!)).filter((face) => face.every((vertex) => names.test(mainBone(vertex))));
  const skin = skinOf(points, faces.flat(), figure.attributes, FIGURE_VERTEX_BYTES, 4, target);
  figureSkins.set(key, skin);
  return skin;
}

export function figureIn(poses: readonly BodyPose[], target = 420, { body = FIRST_BODY, touching = ON_FEET }: { readonly body?: BodyName; readonly touching?: Touching } = {}): Form {
  const skin = figureSkin(target, '', body);
  const { fit, skinning } = DRAWN_BODIES[body];
  const points = skin.form.frames[0]!;
  const held = points.map((_, corner) => skin.bonesOf(corner));
  return {
    ...skin.form,
    frames: poses.map((pose) => {
      const packed = skinning.boneDualQuaternions(fit(pose, touching));
      return points.map((point, corner) => skinVertex(packed, { bones: held[corner]!.map(([bone]) => bone), weights: held[corner]!.map(([, weight]) => weight) }, point));
    }),
  };
}

export function flownBy(target?: number): Form {
  const { pose } = reachedPose(glidingStance({ prone: 1, sway: 0, shift: [0, 0, 0], grips: { L: barGrip(-1, 1), R: barGrip(1, 1) } }));
  return figureIn([pose], target, { touching: BY_HANDS });
}

export const figurePart = (part: string, target: number): Form => figureSkin(target, part).form;
export const walking = (speed: number, target?: number): Form => figureIn(round((share) => targetPose(share, speed)), target);
export const standingStill = (target?: number, body?: BodyName): Form => figureIn(round((share) => targetPose(0, 0, undefined, undefined, share * 7.3)), target, body && { body });
export const sliding = (): Form => figureIn(round((share) => slidden({ aside: 0.12 * Math.sin(2 * Math.PI * share), ahead: 0, edge: 0, dig: 0, lead: 'L', sunk: 0 }, FLAT_GROUND)));
export const leaping = (): Form =>
  figureIn(round((share) => {
    const air = Math.sin(Math.PI * Math.min(1, share * 1.25));
    return acrobatic(targetPose(0.12 + share * 0.3, 5), { air: Math.min(1, air * 1.6), rising: 1 - share * 2, feat: 'none', progress: 0 });
  }));
export const feat = (name: Feat): Form => figureIn(round((share) => acrobatic(targetPose(0, 2), { air: 0, rising: 0, feat: name, progress: share })));

export function fallingAs(shape: FallShapeName, target = 420): Form {
  return figureIn([shapedBody(anglesOf(shape))], target, { touching: IN_THE_AIR });
}

export function wendigo(target = 620): Form {
  const asset = parseWendigo(new Uint8Array(readFileSync('assets/wendigo.bin')));
  const stride = 28;
  const view = new DataView(asset.vertices.buffer, asset.vertices.byteOffset, asset.vertices.byteLength);
  const points = Array.from({ length: asset.vertices.length / stride }, (_, vertex): Vec3 => [0, 4, 8].map((at) => view.getFloat32(vertex * stride + at, true)) as unknown as Vec3);
  const skin = skinOf(points, asset.indices, asset.vertices, stride, 20, target);
  const { skeleton, motions } = asset;
  const hips = boneNamed(skeleton, skeleton.names[0]!);
  return swung(skin, round((share): Carry => {
    const pose = poseAt(motions.sneaky, share);
    const { turns, places } = placedBones(skeleton, pose);
    const middle = places[hips]!;
    return (bone, point) => {
      const own = conjugated(skeleton.bindTurns[bone]!, sub(point, skeleton.bindPlaces[bone]!));
      const [x, y, z] = add(places[bone]!, rotateByQuaternion(turns[bone]!, own));
      return [x - middle[0], y, z - middle[2]];
    };
  }));
}

const snorm = (bytes: Uint8Array, stride: number): readonly Vec3[] => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Array.from({ length: bytes.length / stride }, (_, vertex): Vec3 => [0, 2, 4].map((at) => view.getInt16(vertex * stride + at, true) / 32767) as unknown as Vec3);
};

export function giant(target = 700): Form {
  const asset = parseGiant(readFileSync('assets/giant.bin'));
  const level = asset.levels.find(({ count }) => count / 3 < 30000) ?? asset.levels.at(-1)!;
  const skin = skinOf(snorm(asset.vertices, 24), asset.indices.subarray(level.first, level.first + level.count), asset.vertices, 24, 16, target);
  const flat = { under: () => ({ radius: EVEN_GROUND }), waterRadius: EVEN_GROUND } as unknown as GiantTerrain;
  const route: Route = {
    metres: Infinity,
    points: [],
    at: (travelled) => {
      const [across, up] = [Math.sin(travelled / EVEN_GROUND), Math.cos(travelled / EVEN_GROUND)];
      return { up: [across, up, 0], ahead: [up, -across, 0], right: [0, 0, 1] };
    },
  };
  const body = createGiantBody(asset, route, flat);
  const solid = new Set(body.solidBones);
  const start = 40 * strideMetres;
  return swung(skin, round((share): Carry => {
    const travelled = start + share * strideMetres;
    const frame = route.at(travelled);
    const { turns, places } = body.pose(travelled, 0);
    const beat = Math.sin(2 * Math.PI * share);
    asset.bones.forEach(({ parent, limb, at }, bone) => {
      if (solid.has(bone)) return;
      const held = turns[parent]!;
      places[bone] = add(places[parent]!, rotateByQuaternion(held, scale(asset.offsets[bone]!, GIANT.height)));
      const lift = limb === 'wing' ? 0.05 * beat * Math.sign(at[2]) : limb === 'tail' ? 0.04 * Math.cos(2 * Math.PI * share) : 0;
      turns[bone] = lift === 0 ? held : turnsJoined(held, limb === 'tail' ? turnAbout([0, 1, 0], lift) : turnAbout([1, 0, 0], lift));
    });
    const away = frameTurn(frame);
    const ground = scale(frame.up, EVEN_GROUND);
    return (bone, point) => {
      const world = add(places[bone]!, rotateByQuaternion(turns[bone]!, scale(sub(point, asset.bones[bone]!.at), GIANT.height)));
      return scale(conjugated(away, sub(world, ground)), 1 / GIANT.height);
    };
  }));
}

export function whale(target = 460): Form {
  const asset = parseWhale(readFileSync('assets/whale.bin'));
  const skin = skinOf(snorm(asset.vertices, 24), asset.indices, asset.vertices, 24, 16, target);
  const swimmer = WHALES[0]!;
  const beatSeconds = 1 / (strokesOf(swimmer, 1) - strokesOf(swimmer, 0));
  const pairSeconds = 2 * beatSeconds;
  const at = (seconds: number): Carry => {
    const swum = swumBones(swimmer, asset.bones, seconds);
    return (bone, point) => carriedBy(swum[bone]!, asset.bones[bone]!, point);
  };
  const start = WHALE_SWIM.strokesInRun * beatSeconds * 3;
  const [first, last] = [at(start), at(start + pairSeconds)];
  return swung(skin, round((share): Carry => {
    const now = at(start + share * pairSeconds);
    return (bone, point) => sub(now(bone, point), scale(sub(last(bone, point), first(bone, point)), share));
  }));
}
