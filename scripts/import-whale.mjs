/** @central Turns the space whale model into assets/whale.bin and gives it the skeleton it should have had. The model's own head bone hangs from a point under the belly and its spine starts mid-body, so none of its rig is used. A centre line is fitted through the body from snout to tail, the arched body is unrolled along it, the flukes are levelled, and one spine of evenly spaced joints runs the whole length. Each fin and spike is a chain of its own that grows from the spine joint nearest its root. One of the model's two flukes met the tail by a thread, so the sound one is mirrored to make both, and they turn about the end of the tail. The fin beside the tail grew on the right alone, so it gets a twin on the left. Every vertex of a fin, a spike or a fluke also says how far it lies from the rim (rim-of-skin.mjs). Space is one whale long, nose towards +z, back towards +y. The file is a length, a JSON header that lists every block, then the blocks. */
import { readFile, writeFile } from 'node:fs/promises';
import jpeg from 'jpeg-js';
import { MeshoptSimplifier } from 'meshoptimizer';
import { WHALE_RIM_REACH } from '../src/engine/world/whale-rig.ts';
import { markRim } from './rim-of-skin.mjs';

const [glbPath, outPath = 'assets/whale.bin'] = process.argv.slice(2);
if (!glbPath) throw new Error('usage: node scripts/import-whale.mjs <model.glb> [out.bin]');

const SPINE_JOINTS = 18;
const LINE_NODES = 48;
const LINE_PASSES = 6;
const LINE_DEGREE = 5;
const SLABS = 20;
const TRIANGLE_SHARE = 0.27;
const ATLAS = { width: 2048, height: 1408, quality: 84 };
const PARTS = [
  { name: 'body', limb: 'body', tile: [0, 0, 1024] },
  { name: 'fin right', limb: 'fin', joints: 4, tile: [1024, 0, 512] },
  { name: 'tail fin right', limb: 'ridge', joints: 1, tile: [0, 1024, 256] },
  { name: 'spike 3', limb: 'ridge', joints: 1, tile: [256, 1024, 256] },
  { name: 'cheek fin right', limb: 'fin', joints: 1, tile: [0, 1280, 128] },
  { name: 'cheek fin left', limb: 'fin', joints: 1, tile: [128, 1280, 128] },
  { name: 'spike 4', limb: 'ridge', joints: 1, tile: [256, 1280, 128] },
  { name: 'spike 5', limb: 'ridge', joints: 1, tile: [384, 1280, 128] },
  { name: 'tail finlet right', limb: 'ridge', heldWith: 'tail fin right', tile: [512, 1280, 128] },
  { name: 'fin left', limb: 'fin', joints: 4, tile: [1536, 0, 512] },
  { name: 'belly fin', limb: 'fin', joints: 3, tile: [1024, 512, 512] },
  { name: 'fluke', limb: 'fluke', tile: [1536, 512, 512] },
  { name: 'side fin left', limb: 'fin', joints: 2, tile: [512, 1024, 256] },
  { name: 'side fin right', limb: 'fin', joints: 2, tile: [768, 1024, 256] },
  { name: 'belly finlet', limb: 'fin', joints: 1, tile: [1024, 1024, 256] },
  { name: 'spike 1', limb: 'ridge', joints: 1, tile: [1280, 1024, 256] },
  { name: 'spike 2', limb: 'ridge', joints: 1, tile: [1536, 1024, 256] },
];
const LIMBS = ['body', 'fin', 'fluke', 'ridge'];

const bytes = await readFile(glbPath);
const jsonLength = bytes.readUInt32LE(12);
const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString());
const blob = bytes.subarray(28 + jsonLength);
const ARRAYS = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array };
const WIDTHS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function accessor(index) {
  const { bufferView, byteOffset = 0, componentType, type, count } = gltf.accessors[index];
  const start = (gltf.bufferViews[bufferView].byteOffset ?? 0) + byteOffset;
  const Values = ARRAYS[componentType];
  return new Values(blob.buffer.slice(blob.byteOffset + start, blob.byteOffset + start + count * WIDTHS[type] * Values.BYTES_PER_ELEMENT));
}

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, by) => [a[0] * by, a[1] * by, a[2] * by];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const size = (a) => Math.hypot(...a);
const unit = (a) => scale(a, 1 / (size(a) || 1));
const mix = (a, b, share) => add(a, scale(sub(b, a), share));
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const smooth = (value) => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };
const mean = (points, weights) => scale(points.reduce((sum, point, index) => add(sum, scale(point, weights[index])), [0, 0, 0]), 1 / weights.reduce((sum, weight) => sum + weight, 0));
const rowsOf = (values) => Array.from({ length: values.length / 3 }, (_, row) => [values[row * 3], values[row * 3 + 1], values[row * 3 + 2]]);

const parts = gltf.meshes.map((mesh, index) => {
  const [{ attributes, indices, material }] = mesh.primitives;
  return { ...PARTS[index], points: rowsOf(accessor(attributes.POSITION)), normals: rowsOf(accessor(attributes.NORMAL)), uvs: accessor(attributes.TEXCOORD_0), indices: Uint32Array.from(accessor(indices)), material };
});
const partNamed = (name) => parts.find((part) => part.name === name);
const [body, fluke] = [partNamed('body'), partNamed('fluke')];

function patchesOf({ points, indices }) {
  return Array.from({ length: indices.length / 3 }, (_, face) => {
    const [a, b, c] = [0, 1, 2].map((corner) => points[indices[face * 3 + corner]]);
    return { at: scale(add(a, add(b, c)), 1 / 3), area: size(cross(sub(b, a), sub(c, a))) / 2 };
  });
}

function lengthsAlong(line) {
  const reached = [0];
  for (let node = 1; node < line.length; node++) reached.push(reached[node - 1] + size(sub(line[node], line[node - 1])));
  return reached;
}

function respaced(line, count) {
  const reached = lengthsAlong(line);
  return Array.from({ length: count }, (_, index) => {
    const wanted = (reached.at(-1) * index) / (count - 1);
    const node = clamp(reached.findIndex((metres) => metres >= wanted), 1, line.length - 1);
    return mix(line[node - 1], line[node], (wanted - reached[node - 1]) / (reached[node] - reached[node - 1] || 1));
  });
}

function nearestOn(line, reached, point) {
  let best = { away: Infinity };
  for (let node = 1; node < line.length; node++) {
    const along = sub(line[node], line[node - 1]);
    const whole = dot(along, along);
    const share = clamp(dot(sub(point, line[node - 1]), along) / whole, 0, 1);
    const at = add(line[node - 1], scale(along, share));
    const away = size(sub(point, at));
    if (away < best.away) best = { away, metres: reached[node - 1] + share * Math.sqrt(whole) };
  }
  return best;
}

const patches = patchesOf(body);
const headFirst = [...patches].sort((a, b) => b.at[2] - a.at[2]);
const snout = headFirst[0].at;
const tailEnd = headFirst.at(-1).at;

function solved(matrix, values) {
  const rows = matrix.map((row, index) => [...row, values[index]]);
  rows.forEach((_, pivot) => {
    const best = rows.slice(pivot).reduce((top, row, index) => (Math.abs(row[pivot]) > Math.abs(rows[top][pivot]) ? pivot + index : top), pivot);
    [rows[pivot], rows[best]] = [rows[best], rows[pivot]];
    rows.forEach((row, index) => {
      if (index === pivot) return;
      const share = row[pivot] / rows[pivot][pivot];
      row.forEach((_, column) => { row[column] -= share * rows[pivot][column]; });
    });
  });
  return rows.map((row, index) => row.at(-1) / row[index]);
}

function curveThrough(knots) {
  const middle = (snout[2] + tailEnd[2]) / 2;
  const half = (snout[2] - tailEnd[2]) / 2;
  const powers = (z) => Array.from({ length: LINE_DEGREE + 1 }, (_, power) => ((z - middle) / half) ** power);
  const rows = knots.map(({ at, weight }) => ({ basis: powers(at[2]), at, weight }));
  const matrix = powers(0).map((_, r) => powers(0).map((__, c) => rows.reduce((sum, { basis, weight }) => sum + weight * basis[r] * basis[c], 0)));
  const [across, height] = [0, 1].map((axis) => solved(matrix, powers(0).map((_, r) => rows.reduce((sum, { basis, at, weight }) => sum + weight * basis[r] * at[axis], 0))));
  const nodes = Array.from({ length: LINE_NODES * 4 }, (_, index) => {
    const z = snout[2] + ((tailEnd[2] - snout[2]) * index) / (LINE_NODES * 4 - 1);
    const basis = powers(z);
    return [basis.reduce((sum, value, power) => sum + value * across[power], 0), basis.reduce((sum, value, power) => sum + value * height[power], 0), z];
  });
  return respaced(nodes, LINE_NODES);
}

function fittedLine() {
  const ends = [{ at: snout, weight: 2 }, { at: tailEnd, weight: 2 }];
  let knots = [...ends, ...patches.map(({ at, area }) => ({ at, weight: area * 20 }))];
  let line = curveThrough(knots);
  for (let pass = 0; pass < LINE_PASSES; pass++) {
    const reached = lengthsAlong(line);
    const slabs = Array.from({ length: SLABS }, () => []);
    patches.forEach((patch) => slabs[Math.min(SLABS - 1, Math.floor((nearestOn(line, reached, patch.at).metres / reached.at(-1)) * SLABS))].push(patch));
    const centres = slabs.filter((slab) => slab.length > 0).map((slab) => ({ at: mean(slab.map(({ at }) => at), slab.map(({ area }) => area)), weight: 1 }));
    knots = [...ends, ...centres];
    line = curveThrough(knots);
  }
  return line;
}

const rearmost = (points, direction) => points.reduce((best, point) => (dot(point, direction) > dot(best, direction) ? point : best));

const bodyLine = fittedLine();
const tailward = unit(sub(bodyLine.at(-1), bodyLine.at(-4)));
const flukeCentre = mean(patchesOf(fluke).map(({ at }) => at), patchesOf(fluke).map(({ area }) => area));
const flukeFrom = unit(sub(flukeCentre, bodyLine.at(-4)));
const line = respaced([...bodyLine, add(bodyLine.at(-1), scale(unit(add(tailward, flukeFrom)), Math.max(0.01, dot(sub(rearmost(fluke.points, tailward), bodyLine.at(-1)), tailward) * 0.4)))], LINE_NODES);
const reached = lengthsAlong(line);
const LENGTH = reached.at(-1);

function principalAxes(points) {
  const centre = scale(points.reduce(add, [0, 0, 0]), 1 / points.length);
  const spread = [0, 1, 2].map((row) => [0, 1, 2].map((column) => points.reduce((sum, point) => sum + (point[row] - centre[row]) * (point[column] - centre[column]), 0)));
  const largest = (matrix) => {
    let axis = unit([0.3, 0.5, 0.8]);
    for (let turn = 0; turn < 200; turn++) axis = unit(matrix.map((row) => dot(row, axis)));
    return axis;
  };
  const first = largest(spread);
  const strength = dot(spread.map((row) => dot(row, first)), first);
  const second = largest(spread.map((row, r) => row.map((value, c) => value - strength * first[r] * first[c])));
  return { centre, first, second, third: cross(first, second) };
}

const tangents = line.map((_, node) => unit(sub(line[Math.max(0, node - 1)], line[Math.min(LINE_NODES - 1, node + 1)])));
const flukePlane = principalAxes(fluke.points);
const SIDE = (() => {
  const headSide = [1, 0, 0];
  const sides = [unit(sub(headSide, scale(tangents[0], dot(headSide, tangents[0]))))];
  for (let node = 1; node < LINE_NODES; node++) sides.push(unit(sub(sides[node - 1], scale(tangents[node], dot(sides[node - 1], tangents[node])))));
  return sides;
})();
const lastTangent = tangents.at(-1);
const flukeSpanRaw = unit(cross(flukePlane.third, lastTangent));
const flukeSpan = dot(flukeSpanRaw, SIDE.at(-1)) < 0 ? scale(flukeSpanRaw, -1) : flukeSpanRaw;
const roll = Math.atan2(dot(cross(SIDE.at(-1), flukeSpan), lastTangent), dot(SIDE.at(-1), flukeSpan));
const sides = SIDE.map((side, node) => {
  const angle = roll * smooth((node / (LINE_NODES - 1) - 0.62) / 0.36);
  return add(scale(side, Math.cos(angle)), scale(cross(tangents[node], side), Math.sin(angle)));
});
console.log('whale length', LENGTH.toFixed(3), 'tail roll', ((roll * 180) / Math.PI).toFixed(1), 'degrees');

function frameAt(metres) {
  const place = clamp(metres / reached[1], 0, LINE_NODES - 1.001);
  const [node, share] = [Math.floor(place), place % 1];
  const ahead = unit(mix(tangents[node], tangents[node + 1], share));
  const raw = mix(sides[node], sides[node + 1], share);
  const side = unit(sub(raw, scale(ahead, dot(raw, ahead))));
  return { at: mix(line[node], line[node + 1], share), side, up: cross(ahead, side), ahead, z: 0.5 - metres / LENGTH };
}

const intoFrame = ({ side, up, ahead }, v) => [dot(v, side), dot(v, up), dot(v, ahead)];
const straightened = (frame, point) => add(scale(intoFrame(frame, sub(point, frame.at)), 1 / LENGTH), [0, 0, frame.z]);

function unrolledBody({ points, normals }) {
  const frames = points.map((point) => frameAt(nearestOn(line, reached, point).metres));
  return { points: points.map((point, index) => straightened(frames[index], point)), normals: normals.map((normal, index) => intoFrame(frames[index], normal)) };
}

function rootOf(part) {
  const measured = part.points.map((point) => ({ point, ...nearestOn(line, reached, point) }));
  const touching = measured.sort((a, b) => a.away - b.away).slice(0, Math.ceil(measured.length * 0.06));
  const metres = touching.reduce((sum, entry) => sum + entry.metres, 0) / touching.length;
  return { metres, point: scale(touching.reduce((sum, entry) => add(sum, entry.point), [0, 0, 0]), 1 / touching.length) };
}

function setRigid(part) {
  const { metres, point } = rootOf(part.heldWith ? partNamed(part.heldWith) : part);
  const frame = frameAt(metres);
  return { points: part.points.map((at) => straightened(frame, at)), normals: part.normals.map((normal) => intoFrame(frame, normal)), root: straightened(frame, point) };
}

const spineAt = (joint) => [0, 0, 0.5 - joint / (SPINE_JOINTS - 1)];
const bones = Array.from({ length: SPINE_JOINTS }, (_, joint) => ({ name: `spine ${joint}`, limb: 'body', parent: joint - 1, at: spineAt(joint) }));

function spineWeights(z) {
  const place = clamp((0.5 - z) * (SPINE_JOINTS - 1), 0, SPINE_JOINTS - 1);
  const near = Math.round(place);
  const off = place - near;
  const shares = [[near - 1, 0.5 * (0.5 - off) ** 2], [near, 0.75 - off * off], [near + 1, 0.5 * (0.5 + off) ** 2]];
  const merged = new Map();
  shares.forEach(([joint, weight]) => merged.set(clamp(joint, 0, SPINE_JOINTS - 1), (merged.get(clamp(joint, 0, SPINE_JOINTS - 1)) ?? 0) + weight));
  return [...merged];
}

function chained(part, placed) {
  const tip = placed.points.reduce((best, point) => (size(sub(point, placed.root)) > size(sub(best, placed.root)) ? point : best));
  const along = sub(tip, placed.root);
  const span = dot(along, along);
  const first = bones.length;
  const parent = Math.round(clamp((0.5 - placed.root[2]) * (SPINE_JOINTS - 1), 0, SPINE_JOINTS - 1));
  for (let joint = 0; joint < part.joints; joint++) bones.push({ name: `${part.name} ${joint}`, limb: part.limb, parent: joint === 0 ? parent : first + joint - 1, at: add(placed.root, scale(along, joint / part.joints)) });
  return placed.points.map((point) => {
    const place = clamp((dot(sub(point, placed.root), along) / span) * part.joints - 0.5, 0, part.joints - 1);
    const [low, share] = [Math.floor(place), smooth(place % 1)];
    return share > 0 ? [[first + low, 1 - share], [first + low + 1, share]] : [[first + low, 1]];
  });
}

const FLUKE_JOINT = SPINE_JOINTS - 2;

function fluked({ points }) {
  const first = bones.length;
  const pivot = spineAt(FLUKE_JOINT);
  const reach = Math.max(...points.map((point) => point[0]));
  bones.push({ name: 'fluke', limb: 'fluke', parent: FLUKE_JOINT, at: pivot });
  [1, -1].forEach((side) => bones.push({ name: `fluke tip ${side > 0 ? 'left' : 'right'}`, limb: 'fluke', parent: first, at: [side * reach * 0.4, 0, pivot[2] - 0.03] }));
  return points.map((point) => {
    const free = smooth(size(sub(point, pivot)) / 0.075 - 0.35);
    const bend = 0.8 * smooth((Math.abs(point[0]) / reach - 0.25) / 0.6) * free;
    return [[FLUKE_JOINT, 1 - free], [first, free - bend], [first + (point[0] > 0 ? 1 : 2), bend]].filter(([, weight]) => weight > 0);
  });
}

function mirrored({ points, normals }, { indices, uvs }) {
  const corners = Array.from({ length: indices.length / 3 }, (_, face) => [...indices.subarray(face * 3, face * 3 + 3)]);
  const sound = corners.filter((face) => face.some((vertex) => points[vertex][0] < 0));
  const flip = ([x, y, z]) => [-x, y, z];
  const halved = points.map(([x, y, z]) => [Math.min(x, 0), y, z]);
  const count = points.length;
  return {
    placed: { points: [...halved, ...halved.map(flip)], normals: [...normals, ...normals.map(flip)] },
    surface: { indices: Uint32Array.from(sound.flatMap(([a, b, c]) => [a, b, c, a + count, c + count, b + count])), uvs: Float32Array.from([...uvs, ...uvs]) },
  };
}

function levelled(placed) {
  const { third } = principalAxes(placed.points);
  const up = third[1] < 0 ? scale(third, -1) : third;
  const span = unit(sub([1, 0, 0], scale(up, up[0])));
  const ahead = cross(span, up);
  const turn = (v) => [dot(v, span), dot(v, up), dot(v, ahead)];
  const pivot = [0, 0, Math.max(...placed.points.map((point) => point[2]))];
  const turned = placed.points.map((point) => add(pivot, turn(sub(point, pivot))));
  const middle = (axis) => (Math.max(...turned.map((point) => point[axis])) + Math.min(...turned.map((point) => point[axis]))) / 2;
  const height = turned.reduce((sum, point) => sum + point[1], 0) / turned.length;
  const shift = [-middle(0), -height, 0];
  return { points: turned.map((point) => add(point, shift)), normals: placed.normals.map(turn) };
}

const built = parts.map((part) => {
  if (part.limb === 'body') {
    const placed = unrolledBody(part);
    return { part, ...placed, weights: placed.points.map(([, , z]) => spineWeights(z)) };
  }
  const placed = setRigid(part);
  if (part.limb === 'fluke') {
    const { placed: pair, surface } = mirrored(levelled(placed), part);
    return { part: { ...part, ...surface }, ...pair, weights: fluked(pair) };
  }
  if (part.heldWith) {
    const holder = bones.findIndex(({ name }) => name === `${part.heldWith} 0`);
    return { part, ...placed, weights: placed.points.map(() => [[holder, 1]]) };
  }
  return { part, ...placed, weights: chained(part, placed) };
});

const flipped = ([x, y, z]) => [-x, y, z];

function twinOf({ part, points, normals, weights }) {
  const held = weights[0][0][0];
  const name = bones[held].name.replace('right', 'left');
  if (!bones.some((bone) => bone.name === name)) bones.push({ ...bones[held], name, at: flipped(bones[held].at) });
  const twin = bones.findIndex((bone) => bone.name === name);
  const indices = Uint32Array.from({ length: part.indices.length }, (_, corner) => part.indices[corner - (corner % 3) + ((3 - (corner % 3)) % 3)]);
  return { part: { ...part, indices }, points: points.map(flipped), normals: normals.map(flipped), weights: weights.map(() => [[twin, 1]]) };
}

built.push(...built.filter(({ part }) => part.name.startsWith('tail fin')).map(twinOf));

await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true;
const VERTEX_BYTES = 24;
const vertexBlocks = [];
const indexBlocks = [];
let vertexCount = 0;
for (const { part, points, normals, weights } of built) {
  const flat = Float32Array.from(points.flat());
  const attributes = new Float32Array(points.length * 5);
  points.forEach((_, vertex) => attributes.set([part.uvs[vertex * 2], part.uvs[vertex * 2 + 1], ...normals[vertex]], vertex * 5));
  const wanted = Math.round((part.indices.length * TRIANGLE_SHARE) / 3) * 3;
  const [kept] = MeshoptSimplifier.simplifyWithAttributes(part.indices, flat, 3, attributes, 5, [0.6, 0.6, 0.15, 0.15, 0.15], null, wanted, 0.02);
  const used = [...new Set(kept)];
  const place = new Map(used.map((vertex, index) => [vertex, vertexCount + index]));
  const block = Buffer.alloc(used.length * VERTEX_BYTES);
  const [left, top, side] = part.tile;
  used.forEach((vertex, index) => {
    const start = index * VERTEX_BYTES;
    points[vertex].forEach((value, axis) => block.writeInt16LE(Math.round(value * 32767), start + axis * 2));
    unit(normals[vertex]).forEach((value, axis) => block.writeInt8(Math.round(value * 127), start + 8 + axis));
    block.writeInt8(LIMBS.indexOf(part.limb), start + 11);
    const inset = (value) => (0.5 + clamp(value, 0, 1) * (side - 1)) / side;
    block.writeUInt16LE(Math.round(((left + inset(part.uvs[vertex * 2]) * side) / ATLAS.width) * 65535), start + 12);
    block.writeUInt16LE(Math.round(((top + inset(part.uvs[vertex * 2 + 1]) * side) / ATLAS.height) * 65535), start + 14);
    const shares = weights[vertex].map(([, weight]) => Math.round(weight * 255));
    shares[shares.indexOf(Math.max(...shares))] += 255 - shares.reduce((sum, share) => sum + share, 0);
    weights[vertex].forEach(([joint], slot) => block.writeUInt8(joint, start + 16 + slot));
    shares.forEach((share, slot) => block.writeUInt8(share, start + 20 + slot));
  });
  vertexBlocks.push(block);
  indexBlocks.push(...[...kept].map((vertex) => place.get(vertex)));
  vertexCount += used.length;
}

function atlasImage() {
  const data = new Uint8Array(ATLAS.width * ATLAS.height * 4).fill(255);
  parts.forEach(({ material, tile: [left, top, side] }) => {
    const { source } = gltf.textures[gltf.materials[material].pbrMetallicRoughness.baseColorTexture.index];
    const view = gltf.bufferViews[gltf.images[source].bufferView];
    const { width, data: pixels } = jpeg.decode(blob.subarray(view.byteOffset, view.byteOffset + view.byteLength), { useTArray: true });
    const step = width / side;
    const taken = Math.max(1, step);
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        for (let channel = 0; channel < 3; channel++) {
          let sum = 0;
          for (let v = 0; v < taken; v++) for (let u = 0; u < taken; u++) sum += pixels[((Math.floor(y * step) + v) * width + Math.floor(x * step) + u) * 4 + channel];
          data[((top + y) * ATLAS.width + left + x) * 4 + channel] = sum / (taken * taken);
        }
      }
    }
  });
  return jpeg.encode({ width: ATLAS.width, height: ATLAS.height, data }, ATLAS.quality).data;
}

const vertices = Buffer.concat(vertexBlocks);
markRim(vertices, indexBlocks, (limb) => LIMBS[limb] !== 'body', WHALE_RIM_REACH);
const blocks = { vertices, indices: Buffer.from(Uint16Array.from(indexBlocks).buffer), colour: atlasImage() };
let offset = 0;
const layout = Object.fromEntries(Object.entries(blocks).map(([name, block]) => {
  const place = [offset, block.length];
  offset += Math.ceil(block.length / 4) * 4;
  return [name, place];
}));
const held = bones.map(() => []);
built.forEach(({ points, weights }) => points.forEach((point, vertex) => held[weights[vertex].reduce((best, share) => (share[1] > best[1] ? share : best))[0]].push(point)));
const rounded = (values) => values.map((value) => Number(value.toFixed(5)));
const described = bones.map(({ name, limb, parent, at }, bone) => {
  const points = held[bone].length > 0 ? held[bone] : [at];
  const middle = scale(points.reduce(add, [0, 0, 0]), 1 / points.length);
  const girth = Math.sqrt(points.reduce((sum, point) => sum + size(sub(point, middle)) ** 2, 0) / points.length);
  return { name, limb, parent, at: rounded(at), middle: rounded(middle), girth: rounded([girth])[0] };
});
const text = Buffer.from(JSON.stringify({ bones: described, blocks: layout }));
const padded = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
const lengthWord = Buffer.alloc(4);
lengthWord.writeUInt32LE(padded.length);
await writeFile(outPath, Buffer.concat([lengthWord, padded, ...Object.values(blocks).map((block) => Buffer.concat([block, Buffer.alloc((4 - (block.length % 4)) % 4)]))]));
console.log(vertexCount, 'vertices', indexBlocks.length / 3, 'triangles', bones.length, 'bones', Object.fromEntries(Object.entries(blocks).map(([name, block]) => [name, block.length])));
