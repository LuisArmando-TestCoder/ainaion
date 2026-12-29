/** @central Turns a rigged model into one of the being's bodies: its mesh, bound to the engine's own bones, and its rest pose. BODIES names the two bodies, how tall each stands and which files are its own. Landmarks come from scripts/landmarks-from-skeleton.mjs; afterwards scripts/rig-hands.mjs binds the hands. */
import { readFile, writeFile } from 'node:fs/promises';
import jpeg from 'jpeg-js';
import { MeshoptSimplifier } from 'meshoptimizer';
import { withFinerJoints } from './finer-joints.mjs';

const TARGET_TRIANGLES = 24000;
const INFLUENCES = 4;
const FALLOFF = 5;
const SMOOTHING = 0.5;
const SMOOTHING_PASSES = 6;
const HINGES = { elbowL: { below: 'wristL', bendsWithin: 0.045 }, elbowR: { below: 'wristR', bendsWithin: 0.045 } };

const BODIES = {
  male: { stature: 1.72, landmarksPath: 'assets/figure-landmarks.json', outPath: 'assets/figure.bin', rigPath: 'src/engine/body/figure-rig.ts', restName: 'FIGURE_REST' },
  female: { stature: 1.62, landmarksPath: 'assets/figure-female-landmarks.json', outPath: 'assets/figure-female.bin', rigPath: 'src/engine/body/female-rig.ts', restName: 'FEMALE_REST', handsName: 'FEMALE_HANDS', hasCoarseJoints: true },
};
const [glbPath, bodyName] = process.argv.slice(2);
const target = BODIES[bodyName];
if (!glbPath || !target) throw new Error(`usage: node scripts/import-figure.mjs <model.glb> <${Object.keys(BODIES).join('|')}>`);

const PARENT = {
  belly: 'pelvis', chest: 'belly', neck: 'chest', head: 'neck',
  hipL: 'pelvis', kneeL: 'hipL', ankleL: 'kneeL', toeL: 'ankleL',
  hipR: 'pelvis', kneeR: 'hipR', ankleR: 'kneeR', toeR: 'ankleR',
  shoulderL: 'chest', elbowL: 'shoulderL', wristL: 'elbowL', handL: 'wristL',
  shoulderR: 'chest', elbowR: 'shoulderR', wristR: 'elbowR', handR: 'wristR',
};
const BONES = Object.entries(PARENT).map(([child, parent]) => ({ parent, child }));
const BONE_INDEX = Object.fromEntries(BONES.map((bone, index) => [bone.child, index]));

function readGlb(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  const binStart = 20 + jsonLength + 8;
  const accessor = (index) => {
    const a = json.accessors[index];
    const bv = json.bufferViews[a.bufferView];
    const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const Type = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    const offset = binStart + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new Type(bytes.buffer.slice(bytes.byteOffset + offset, bytes.byteOffset + offset + a.count * width * Type.BYTES_PER_ELEMENT));
  };
  const image = (index) => {
    const bv = json.bufferViews[json.images[index].bufferView];
    const start = binStart + (bv.byteOffset ?? 0);
    return bytes.subarray(start, start + bv.byteLength);
  };
  const primitive = json.meshes[0].primitives[0];
  const material = json.materials[primitive.material ?? 0];
  const colorTexture = material.pbrMetallicRoughness?.baseColorTexture?.index;
  return {
    positions: accessor(primitive.attributes.POSITION),
    uvs: accessor(primitive.attributes.TEXCOORD_0),
    indices: Uint32Array.from(accessor(primitive.indices)),
    baseColor: colorTexture === undefined ? null : image(json.textures[colorTexture].source),
    skin: skinOf(json, primitive, accessor),
  };
}

function skinOf(json, primitive, accessor) {
  const skin = json.skins?.[0];
  if (!skin || primitive.attributes.JOINTS_0 === undefined) return null;
  return {
    names: skin.joints.map((node) => json.nodes[node].name.split(':').at(-1)),
    joints: accessor(primitive.attributes.JOINTS_0),
    weights: accessor(primitive.attributes.WEIGHTS_0),
  };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const length = (a) => Math.hypot(a[0], a[1], a[2]);

const AXIS = { x: 0, y: 1, z: 2 };

function axisReader(spec) {
  const sign = spec.startsWith('-') ? -1 : 1;
  const index = AXIS[spec.at(-1)];
  return (point) => sign * point[index];
}

function bodyFrameOf(axes) {
  const [right, up, forward] = [axes.right, axes.up, axes.forward].map(axisReader);
  return (point, size, middle = 0) => [(right(point) - middle) * size, up(point) * size, forward(point) * size];
}

function segmentDistance(p, a, b) {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / Math.max(dot(ab, ab), 1e-12)));
  return length(sub(p, add(a, scale(ab, t))));
}

function adjacent(i, j) {
  if (i === j) return true;
  const a = BONES[i];
  const b = BONES[j];
  return a.child === b.parent || b.child === a.parent || a.parent === b.parent;
}

const FLESH_RADIUS = {
  belly: 0.13, chest: 0.14, neck: 0.07, head: 0.07,
  hipL: 0.11, kneeL: 0.08, ankleL: 0.055, toeL: 0.04,
  hipR: 0.11, kneeR: 0.08, ankleR: 0.055, toeR: 0.04,
  shoulderL: 0.09, elbowL: 0.05, wristL: 0.04, handL: 0.035,
  shoulderR: 0.09, elbowR: 0.05, wristR: 0.04, handR: 0.035,
};

function allowedBones(nearest) {
  return BONES.map((_, index) => adjacent(nearest, index));
}

function rawWeights(point, joints) {
  const distances = BONES.map((bone) => Math.max(segmentDistance(point, joints[bone.parent], joints[bone.child]) - FLESH_RADIUS[bone.child], 0));
  const nearest = distances.indexOf(Math.min(...distances));
  const closest = distances[nearest] + 0.01;
  const allowed = allowedBones(nearest);
  const raw = BONES.map((_, index) => (allowed[index] ? Math.pow(closest / (distances[index] + 0.01), FALLOFF) : 0));
  const total = raw.reduce((sum, value) => sum + value, 0);
  return { weights: raw.map((value) => value / total), allowed };
}

const SPINE_BONE = { Spine: 'chest', Spine1: 'chest', Spine2: 'neck', Neck: 'head', Head: 'head', HeadTop_End: 'head' };
const SIDED_BONE = [
  [/^Shoulder$/, 'shoulder'], [/^Arm$/, 'elbow'], [/^ForeArm$/, 'wrist'], [/^Hand/, 'hand'],
  [/^UpLeg$/, 'knee'], [/^Leg$/, 'ankle'], [/^(Foot|ToeBase|Toe_End)$/, 'toe'],
];
const ENGINE_SIDE = { Left: 'R', Right: 'L' };

function engineBoneOf(name, point, joints) {
  if (SPINE_BONE[name]) return SPINE_BONE[name];
  const sided = /^(Left|Right)(.+)$/.exec(name);
  if (sided) {
    const match = SIDED_BONE.find(([pattern]) => pattern.test(sided[2]));
    if (!match) throw new Error(`no engine bone for the model's ${name} joint`);
    return `${match[1]}${ENGINE_SIDE[sided[1]]}`;
  }
  if (point[1] >= joints.pelvis[1]) return 'belly';
  return point[0] < joints.pelvis[0] ? 'hipL' : 'hipR';
}

function authoredWeights(skin, vertex, point, joints) {
  const weights = BONES.map(() => 0);
  for (let k = 0; k < 4; k++) {
    const weight = skin.weights[vertex * 4 + k];
    if (weight > 0) weights[BONE_INDEX[engineBoneOf(skin.names[skin.joints[vertex * 4 + k]], point, joints)]] += weight;
  }
  const total = weights.reduce((sum, value) => sum + value, 0);
  const shares = weights.map((value) => value / total);
  const near = allowedBones(shares.indexOf(Math.max(...shares)));
  return { weights: shares, allowed: near.map((isNear, bone) => isNear || shares[bone] > 0) };
}

function weldedIds(positions, count) {
  const ids = new Map();
  return Int32Array.from({ length: count }, (_, v) => {
    const key = [0, 1, 2].map((k) => Math.round(positions[v * 3 + k] * 1e5)).join(',');
    if (!ids.has(key)) ids.set(key, v);
    return ids.get(key);
  });
}

function neighbours(indices, count, welded) {
  const sets = Array.from({ length: count }, () => new Set());
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [welded[indices[t]], welded[indices[t + 1]], welded[indices[t + 2]]];
    sets[a].add(b).add(c);
    sets[b].add(a).add(c);
    sets[c].add(a).add(b);
  }
  return sets.map((set) => [...set]);
}

function diffuse(raw, links) {
  let current = raw.map((vertex) => vertex.weights);
  for (let pass = 0; pass < SMOOTHING_PASSES; pass++) {
    current = current.map((own, v) => {
      if (links[v].length === 0) return own;
      const blended = own.map((value, bone) =>
        raw[v].allowed[bone] ? (1 - SMOOTHING) * value + (SMOOTHING * links[v].reduce((sum, n) => sum + current[n][bone], 0)) / links[v].length : 0,
      );
      const total = blended.reduce((sum, value) => sum + value, 0);
      return blended.map((value) => value / total);
    });
  }
  return current;
}

const smooth = (share) => {
  const x = Math.max(0, Math.min(1, share));
  return x * x * (3 - 2 * x);
};

function hinged(weights, point, joints) {
  return Object.entries(HINGES).reduce((shares, [joint, { below, bendsWithin }]) => {
    const along = sub(joints[below], joints[joint]);
    const past = dot(sub(point, joints[joint]), along) / length(along);
    const [upper, lower] = [BONE_INDEX[joint], BONE_INDEX[below]];
    const both = shares[upper] + shares[lower];
    const toLower = both * smooth(0.5 + past / (2 * bendsWithin));
    return shares.map((share, bone) => (bone === upper ? both - toLower : bone === lower ? toLower : share));
  }, weights);
}

function strongest(weights) {
  const bones = weights.map((_, index) => index).sort((a, b) => weights[b] - weights[a]).slice(0, INFLUENCES);
  const total = bones.reduce((sum, bone) => sum + weights[bone], 0);
  const quantised = bones.map((bone) => Math.round((weights[bone] / total) * 255));
  quantised[0] += 255 - quantised.reduce((sum, value) => sum + value, 0);
  return { bones, weights: quantised };
}

const LIMB_OF = {
  shoulderL: 'armL', elbowL: 'armL', wristL: 'armL', handL: 'armL',
  shoulderR: 'armR', elbowR: 'armR', wristR: 'armR', handR: 'armR',
  hipL: 'legL', kneeL: 'legL', ankleL: 'legL', toeL: 'legL',
  hipR: 'legR', kneeR: 'legR', ankleR: 'legR', toeR: 'legR',
};


function bridgesLimbs(a, b) {
  const limbs = [LIMB_OF[a], LIMB_OF[b]];
  return limbs[0] !== undefined && limbs[1] !== undefined && limbs[0] !== limbs[1] && !adjacent(BONE_INDEX[a], BONE_INDEX[b]);
}

function withoutLimbBridges(indices, dominantBone) {
  const kept = [];
  for (let t = 0; t < indices.length; t += 3) {
    const bones = [0, 1, 2].map((k) => dominantBone(indices[t + k]));
    if (!bridgesLimbs(bones[0], bones[1]) && !bridgesLimbs(bones[1], bones[2]) && !bridgesLimbs(bones[0], bones[2])) kept.push(indices[t], indices[t + 1], indices[t + 2]);
  }
  return Uint32Array.from(kept);
}

function sampler(jpegBytes) {
  if (!jpegBytes) return () => [24, 24, 26];
  const image = jpeg.decode(jpegBytes, { useTArray: true, maxMemoryUsageInMB: 2048 });
  return (u, v) => {
    const x = Math.min(image.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * image.width)));
    const y = Math.min(image.height - 1, Math.max(0, Math.floor((v - Math.floor(v)) * image.height)));
    const i = (y * image.width + x) * 4;
    return [image.data[i], image.data[i + 1], image.data[i + 2]];
  };
}

const model = readGlb(new Uint8Array(await readFile(glbPath)));
const { joints: landmarks, modelAxes, hands, evens } = JSON.parse(await readFile(target.landmarksPath, 'utf8'));
const toBody = bodyFrameOf(modelAxes);
let modelHeight = 0;
for (let i = 1; i < model.positions.length; i += 3) modelHeight = Math.max(modelHeight, model.positions[i]);
const size = target.stature / modelHeight;
const middle = toBody(landmarks.pelvis, 1)[0];
const joints = Object.fromEntries(Object.entries(landmarks).map(([name, point]) => [name, toBody(point, size, middle)]));

function evened(vertex) {
  const own = [0, 1, 2].map((axis) => model.positions[vertex * 3 + axis]);
  if (!evens || !model.skin) return own;
  const moves = [0, 1, 2, 3].map((k) => scale(evens[model.skin.names[model.skin.joints[vertex * 4 + k]]], model.skin.weights[vertex * 4 + k]));
  return moves.reduce(add, own);
}

await MeshoptSimplifier.ready;
const vertexCount = model.positions.length / 3;
const alreadySmall = model.indices.length <= TARGET_TRIANGLES * 3;
const [simplified] = alreadySmall ? [model.indices] : MeshoptSimplifier.simplify(model.indices, model.positions, 3, TARGET_TRIANGLES * 3, 0.02, ['LockBorder']);
const [remap, uniqueCount] = MeshoptSimplifier.compactMesh(simplified);
const used = new Int32Array(uniqueCount);
for (let old = 0; old < vertexCount; old++) if (remap[old] !== 0xffffffff) used[remap[old]] = old;

const color = sampler(model.baseColor);
const points = Array.from(used, (old) => toBody(evened(old), size, middle));
const raw = points.map((point, v) => (model.skin ? authoredWeights(model.skin, used[v], point, joints) : rawWeights(point, joints)));
const welded = weldedIds(points.flat(), uniqueCount);
const smoothed = diffuse(raw, neighbours(simplified, uniqueCount, welded));
const coarse = {
  vertices: points.map((point, v) => ({ point, uv: [0, 1].map((k) => model.uvs[used[v] * 2 + k]), weights: hinged(smoothed[welded[v]], point, joints) })),
  triangles: Array.from({ length: simplified.length / 3 }, (_, t) => Array.from(simplified.subarray(t * 3, t * 3 + 3))),
};
const { vertices, triangles: skin } = target.hasCoarseJoints ? withFinerJoints(coarse, joints, TARGET_TRIANGLES) : coarse;
const positions = Float32Array.from(vertices.flatMap(({ point }) => point));
const attributes = Uint8Array.from(vertices.flatMap(({ uv, weights: shares }) => {
  const { bones, weights } = strongest(shares);
  return [...color(...uv), 255, ...bones, ...weights];
}));

const kept = model.skin ? Uint32Array.from(skin.flat()) : withoutLimbBridges(Uint32Array.from(skin.flat()), (v) => BONES[attributes[v * 12 + 4]].child);
const triangles = kept.length / 3;
const bridges = skin.length - triangles;
const header = new Uint32Array([vertices.length, kept.length]);
const indices = vertices.length < 65536 ? Uint16Array.from(kept) : kept;
const padding = new Uint8Array((4 - (indices.byteLength % 4)) % 4);
await writeFile(target.outPath, Buffer.concat([header, positions, attributes, indices, padding].map((part) => Buffer.from(part.buffer, part.byteOffset, part.byteLength))));

const written = (point) => `[${point.map((value) => value.toFixed(4)).join(', ')}]`;
const rig = Object.entries(joints).map(([name, point]) => `  ${name}: ${written(point)},`).join('\n');
const rest = `export const ${target.restName}: BodyPose = {\n${rig}\n};\n`;
const bones = BONES.map((bone) => `'${bone.child}'`).join(', ');
const ownBones = `import type { BodyPose, Joint } from './anatomy.ts';\n\nexport const FIGURE_BONES: readonly Joint[] = [${bones}];\n\n${rest}`;
const fingers = Object.entries(hands ?? {}).map(([finger, points]) => `  ${finger}: [${points.map((point) => written(toBody(point, size, middle))).join(', ')}],`).join('\n');
const ownHands = `import type { BodyPose } from './anatomy.ts';\nimport type { HandRest } from './hand-rig.ts';\n\n${rest}\nexport const ${target.handsName}: HandRest = {\n${fingers}\n};\n`;
await writeFile(target.rigPath, target.handsName ? ownHands : ownBones);
console.log(`${vertexCount} vertices -> ${vertices.length}, ${model.indices.length / 3} triangles -> ${triangles}, scale ${size.toFixed(3)}, ${bridges} limb-bridging triangles dropped, weights ${model.skin ? "from the model's skeleton" : 'from distance to bones'}`);
