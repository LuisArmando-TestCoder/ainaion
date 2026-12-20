import { readFile, writeFile } from 'node:fs/promises';
import jpeg from 'jpeg-js';
import { MeshoptSimplifier } from 'meshoptimizer';

const TARGET_TRIANGLES = 14000;
const BODY_LEG_LENGTH = 0.8446;
const INFLUENCES = 4;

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

function skin(point, joints) {
  const distances = BONES.map((bone) => segmentDistance(point, joints[bone.parent], joints[bone.child]));
  const nearest = distances.indexOf(Math.min(...distances));
  const candidates = BONES.map((_, index) => index)
    .filter((index) => adjacent(nearest, index))
    .sort((a, b) => distances[a] - distances[b])
    .slice(0, INFLUENCES);
  const closest = distances[nearest] + 0.01;
  const raw = candidates.map((index) => Math.pow(closest / (distances[index] + 0.01), 6));
  const total = raw.reduce((sum, value) => sum + value, 0);
  const weights = raw.map((value) => Math.round((value / total) * 255));
  weights[0] += 255 - weights.reduce((sum, value) => sum + value, 0);
  while (candidates.length < INFLUENCES) {
    candidates.push(nearest);
    weights.push(0);
  }
  return { bones: candidates, weights };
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
for (let v = 0; v < uniqueCount; v++) {
  const old = used[v];
  const point = toBody([model.positions[old * 3], model.positions[old * 3 + 1], model.positions[old * 3 + 2]], size);
  positions.set(point, v * 3);
  const rgb = color(model.uvs[old * 2], model.uvs[old * 2 + 1]);
  const { bones, weights } = skin(point, joints);
  attributes.set([...rgb, 255, ...bones, ...weights], v * 12);
}

const triangles = simplified.length / 3;
const header = new Uint32Array([uniqueCount, simplified.length]);
const indices = uniqueCount < 65536 ? Uint16Array.from(simplified) : simplified;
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
