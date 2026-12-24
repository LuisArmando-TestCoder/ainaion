/** @central Turns the white giant into assets/giant.bin: one mesh in four levels of detail that share their vertices, two sheets of pictures, and the rebuilt skeleton. The two nearest levels keep the seams of the pictures. The two farthest are clustered from the welded surface and are coloured by one shade kept in each vertex. One unit is the giant's height. The file is a length, a JSON header that lists every block, then the blocks. */
import { writeFile } from 'node:fs/promises';
import { MeshoptSimplifier } from 'meshoptimizer';
import { onSheet, shadesOf, sheetOf } from './giant/atlas.mjs';
import { clusteredTo } from './giant/clustered.mjs';
import { readGiant } from './giant/read-giant.mjs';
import { unit } from './giant/vectors.mjs';

const [glbPath, outPath = 'assets/giant.bin'] = process.argv.slice(2);
if (!glbPath) throw new Error('usage: node scripts/import-giant.mjs <model.glb> [out.bin]');

const PICTURED = [{ triangles: 60000, error: 0.0004 }, { triangles: 20000, error: 0.004 }];
const PLAIN = [10000, 3000];
const VERTEX_BYTES = 24;
const POSITION_SCALE = 32767;

const { parts, mesh, bones, weightsOf } = await readGiant(glbPath);
await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true;

const starts = [];
let total = 0;
parts.forEach(({ positions }) => {
  starts.push(total);
  total += positions.length / 3;
});
const positions = new Float32Array(total * 3);
const attributes = new Float32Array(total * 5);
const indices = Uint32Array.from(parts.flatMap(({ indices: own }, part) => [...own].map((vertex) => vertex + starts[part])));
const source = Array.from({ length: total });
parts.forEach((part, index) => {
  positions.set(part.positions, starts[index] * 3);
  for (let vertex = 0; vertex < part.positions.length / 3; vertex++) {
    const uv = onSheet(index, part.uvs[vertex * 2], part.uvs[vertex * 2 + 1]);
    attributes.set([...uv, ...part.normals.subarray(vertex * 3, vertex * 3 + 3)], (starts[index] + vertex) * 5);
    source[starts[index] + vertex] = { part: index, vertex };
  }
});

const unitScale = MeshoptSimplifier.getScale(positions, 3);
const pictured = PICTURED.map(({ triangles, error }) => {
  const [kept, reached] = MeshoptSimplifier.simplifyWithAttributes(indices, positions, 3, attributes, 5, [0.5, 0.5, 0.02, 0.02, 0.02], null, triangles * 3, error);
  return { kept, error: reached * unitScale };
});
const firstAt = new Map();
mesh.welds.forEach((weld, part) => weld.forEach((point, vertex) => firstAt.has(point) || firstAt.set(point, starts[part] + vertex)));
const normalAt = (vertex) => attributes.subarray(vertex * 5 + 2, vertex * 5 + 5);
const pointNormals = mesh.points.map((_, point) => [...normalAt(firstAt.get(point))]);
const plain = PLAIN.map((triangles) => {
  const { faces, error } = clusteredTo(triangles, mesh.faces, mesh.points, pointNormals);
  return { kept: faces.flat().map((point) => firstAt.get(point)), error, plain: true };
});
const levels = [...pictured, ...plain];
const shades = parts.map(({ colour, uvs }) => shadesOf(colour, uvs));
const used = [...new Set(levels.flatMap(({ kept }) => [...kept]))];
const place = new Map(used.map((vertex, index) => [vertex, index]));

const vertices = Buffer.alloc(used.length * VERTEX_BYTES);
used.forEach((vertex, index) => {
  const start = index * VERTEX_BYTES;
  const shares = weightsOf(source[vertex].part, source[vertex].vertex);
  const rounded = shares.map(([, weight]) => Math.round(weight * 255));
  rounded[0] += 255 - rounded.reduce((sum, weight) => sum + weight, 0);
  positions.subarray(vertex * 3, vertex * 3 + 3).forEach((value, axis) => vertices.writeInt16LE(Math.round(value * POSITION_SCALE), start + axis * 2));
  unit(attributes.subarray(vertex * 5 + 2, vertex * 5 + 5)).forEach((value, axis) => vertices.writeInt8(Math.round(value * 127), start + 8 + axis));
  vertices.writeInt8(Math.round(shades[source[vertex].part][source[vertex].vertex] * 127), start + 11);
  attributes.subarray(vertex * 5, vertex * 5 + 2).forEach((value, axis) => vertices.writeUInt16LE(Math.round(value * 65535), start + 12 + axis * 2));
  shares.forEach(([bone], slot) => vertices.writeUInt8(bone, start + 16 + slot));
  rounded.forEach((weight, slot) => vertices.writeUInt8(weight, start + 20 + slot));
});

const allIndices = Uint32Array.from(levels.flatMap(({ kept }) => [...kept].map((vertex) => place.get(vertex))));
const blocks = { vertices, indices: Buffer.from(allIndices.buffer), colour: sheetOf(parts.map(({ colour }) => colour)), relief: sheetOf(parts.map(({ relief }) => relief)) };
let offset = 0;
const layout = Object.fromEntries(Object.entries(blocks).map(([name, block]) => {
  const span = [offset, block.length];
  offset += Math.ceil(block.length / 4) * 4;
  return [name, span];
}));
let first = 0;
const drawn = levels.map(({ kept, error, plain = false }) => {
  const level = { first, count: kept.length, error: Number(error.toFixed(5)), plain };
  first += kept.length;
  return level;
});
const header = { bones: bones.map(({ name, parent, at, limb }) => ({ name, parent, limb, at: at.map((value) => Number(value.toFixed(5))) })), levels: drawn, blocks: layout };
const text = Buffer.from(JSON.stringify(header));
const padded = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
const lengthWord = Buffer.alloc(4);
lengthWord.writeUInt32LE(padded.length);
await writeFile(outPath, Buffer.concat([lengthWord, padded, ...Object.values(blocks).map((block) => Buffer.concat([block, Buffer.alloc((4 - (block.length % 4)) % 4)]))]));
console.log(used.length, 'vertices', bones.length, 'bones', drawn.map(({ count, error }) => `${count / 3} triangles within ${error}`), Object.fromEntries(Object.entries(blocks).map(([name, block]) => [name, block.length])));
