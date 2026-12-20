import { readFile, writeFile } from 'node:fs/promises';
import jpeg from 'jpeg-js';
import { MeshoptSimplifier } from 'meshoptimizer';

const TARGET_TRIANGLES = 14000;
const BODY_LEG_LENGTH = 0.8446;
const INFLUENCES = 4;
const FALLOFF = 5;
const SMOOTHING = 0.5;
const SMOOTHING_PASSES = 6;

const [glbPath, landmarksPath = 'assets/figure-landmarks.json', outPath = 'assets/figure.bin', rigPath = 'src/engine/body/figure-rig.ts'] = process.argv.slice(2);
if (!glbPath) throw new Error('usage: node scripts/import-figure.mjs <model.glb> [landmarks.json] [out.bin] [rig.ts]');

const PARENT = {
  belly: 'pelvis', chest: 'belly', neck: 'chest', head: 'neck',
  hipL: 'pelvis', kneeL: 'hipL', ankleL: 'kneeL', toeL: 'ankleL',
  hipR: 'pelvis', kneeR: 'hipR', ankleR: 'kneeR', toeR: 'ankleR',
  shoulderL: 'chest', elbowL: 'shoulderL', wristL: 'elbowL', handL: 'wristL',
  shoulderR: 'chest', elbowR: 'shoulderR', wristR: 'elbowR', handR: 'wristR',
};
const BONES = Object.entries(PARENT).map(([child, parent]) => ({ parent, child }));

function readGlb(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  const binStart = 20 + jsonLength + 8;
  const accessor = (index) => {
    const a = json.accessors[index];
    const bv = json.bufferViews[a.bufferView];
    const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const Type = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType];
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
  };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const length = (a) => Math.hypot(a[0], a[1], a[2]);

function toBody(point, size) {
  return [point[2] * size, point[1] * size, -point[0] * size];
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
  belly: 'torso', chest: 'torso',
};

const BONE_INDEX = Object.fromEntries(BONES.map((bone, index) => [bone.child, index]));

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
const landmarks = JSON.parse(await readFile(landmarksPath, 'utf8')).joints;
const modelLeg = length(sub(landmarks.kneeL, landmarks.hipL)) + length(sub(landmarks.ankleL, landmarks.kneeL));
const size = BODY_LEG_LENGTH / modelLeg;
const joints = Object.fromEntries(Object.entries(landmarks).map(([name, point]) => [name, toBody(point, size)]));

await MeshoptSimplifier.ready;
const vertexCount = model.positions.length / 3;
const [simplified] = MeshoptSimplifier.simplify(model.indices, model.positions, 3, TARGET_TRIANGLES * 3, 0.02, ['LockBorder']);
const [remap, uniqueCount] = MeshoptSimplifier.compactMesh(simplified);
const used = new Int32Array(uniqueCount);
for (let old = 0; old < vertexCount; old++) if (remap[old] !== 0xffffffff) used[remap[old]] = old;

const color = sampler(model.baseColor);
const positions = new Float32Array(uniqueCount * 3);
const attributes = new Uint8Array(uniqueCount * 12);
const raw = [];
for (let v = 0; v < uniqueCount; v++) {
  const old = used[v];
  const point = toBody([model.positions[old * 3], model.positions[old * 3 + 1], model.positions[old * 3 + 2]], size);
  positions.set(point, v * 3);
  raw.push(rawWeights(point, joints));
}
const welded = weldedIds(positions, uniqueCount);
const smoothed = diffuse(raw, neighbours(simplified, uniqueCount, welded));
for (let v = 0; v < uniqueCount; v++) {
  const old = used[v];
  const rgb = color(model.uvs[old * 2], model.uvs[old * 2 + 1]);
  const { bones, weights } = strongest(smoothed[welded[v]]);
  attributes.set([...rgb, 255, ...bones, ...weights], v * 12);
}

const kept = withoutLimbBridges(simplified, (v) => BONES[attributes[v * 12 + 4]].child);
const triangles = kept.length / 3;
const header = new Uint32Array([uniqueCount, kept.length]);
const indices = uniqueCount < 65536 ? Uint16Array.from(kept) : kept;
const padding = new Uint8Array((4 - (indices.byteLength % 4)) % 4);
await writeFile(outPath, Buffer.concat([header, positions, attributes, indices, padding].map((part) => Buffer.from(part.buffer, part.byteOffset, part.byteLength))));

const rig = Object.entries(joints)
  .map(([name, p]) => `  ${name}: [${p.map((value) => value.toFixed(4)).join(', ')}],`)
  .join('\n');
const bones = BONES.map((bone) => `'${bone.child}'`).join(', ');
await writeFile(
  rigPath,
  `import type { BodyPose, Joint } from './anatomy.ts';\n\nexport const FIGURE_BONES: readonly Joint[] = [${bones}];\n\nexport const FIGURE_REST: BodyPose = {\n${rig}\n};\n`,
);
console.log(`${vertexCount} vertices -> ${uniqueCount}, ${model.indices.length / 3} triangles -> ${triangles}, scale ${size.toFixed(3)}`);
