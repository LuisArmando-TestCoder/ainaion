/** @central Reads and writes GLB files for the giant: accessors in and out, and the pictures a material points at. */
import { readFile, writeFile } from 'node:fs/promises';

const ARRAYS = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array };
const WIDTHS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const CODES = new Map([[Float32Array, 5126], [Uint32Array, 5125], [Uint16Array, 5123], [Uint8Array, 5121]]);
const JSON_CHUNK = 0x4e4f534a;
const BINARY_CHUNK = 0x004e4942;
const padded = (bytes, filler) => Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4, filler)]);

export async function readGlb(path) {
  const bytes = await readFile(path);
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString());
  const blob = bytes.subarray(28 + jsonLength);
  const viewBytes = (index) => {
    const { byteOffset = 0, byteLength } = gltf.bufferViews[index];
    return blob.subarray(byteOffset, byteOffset + byteLength);
  };
  const accessor = (index) => {
    const { bufferView, byteOffset = 0, componentType, type, count } = gltf.accessors[index];
    const Values = ARRAYS[componentType];
    const from = viewBytes(bufferView).subarray(byteOffset);
    return new Values(Uint8Array.from(from.subarray(0, count * WIDTHS[type] * Values.BYTES_PER_ELEMENT)).buffer);
  };
  const picture = (slot) => viewBytes(gltf.images[gltf.textures[slot.index].source].bufferView);
  return { gltf, accessor, picture };
}

export function createGlb() {
  const gltf = { asset: { version: '2.0', generator: 'ainaion import-giant' }, accessors: [], bufferViews: [], buffers: [] };
  const chunks = [];
  let length = 0;
  const view = (bytes, target) => {
    const block = padded(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), 0);
    gltf.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.byteLength, ...(target && { target }) });
    chunks.push(block);
    length += block.length;
    return gltf.bufferViews.length - 1;
  };
  const accessor = (values, type, { target, bounded, normalized } = {}) => {
    const width = WIDTHS[type];
    const columns = Array.from({ length: width }, (_, column) => column);
    const reach = (pick, start) => columns.map((column) => values.reduce((best, value, index) => (index % width === column ? pick(best, value) : best), start));
    gltf.accessors.push({
      bufferView: view(values, target),
      componentType: CODES.get(values.constructor),
      count: values.length / width,
      type,
      ...(normalized && { normalized }),
      ...(bounded && { min: reach(Math.min, Infinity), max: reach(Math.max, -Infinity) }),
    });
    return gltf.accessors.length - 1;
  };
  const write = async (path) => {
    gltf.buffers.push({ byteLength: length });
    const text = padded(Buffer.from(JSON.stringify(gltf)), ' ');
    const words = (...values) => Buffer.from(Uint32Array.from(values).buffer);
    await writeFile(path, Buffer.concat([words(0x46546c67, 2, 28 + text.length + length), words(text.length, JSON_CHUNK), text, words(length, BINARY_CHUNK), ...chunks]));
  };
  return { gltf, view, accessor, write };
}
