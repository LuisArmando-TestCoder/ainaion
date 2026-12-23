/** @central Turns the Wendigo model and its own clips into assets/wendigo.bin: mesh, two small textures, skeleton, and three motions. The sad walk is half a cycle closed by its own mirror image, the sneaky walk is the full cycle that repeats best, and the rise is the part of the horror walk that stands up. The file is a length, a JSON header that lists every block, then the blocks. */
import { readFile, writeFile } from 'node:fs/promises';
import jpeg from 'jpeg-js';

const [glbPath, outPath = 'assets/wendigo.bin'] = process.argv.slice(2);
if (!glbPath) throw new Error('usage: node scripts/import-wendigo.mjs <model.glb> [out.bin]');

const STATURE_SCALE = 3;
const TEXTURE_SIDE = 1024;
const JPEG_QUALITY = 86;
const LOOP_SAMPLES = 48;
const RISE_FRAMES = [0, 34];
const CONTACT = { height: 0.03, slowest: 0.16 };
const FRAMES_PER_SECOND = 24;

const bytes = await readFile(glbPath);
const jsonLength = bytes.readUInt32LE(12);
const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString());
const blob = bytes.subarray(28 + jsonLength);
const READERS = { 5126: [4, 'readFloatLE'], 5125: [4, 'readUInt32LE'], 5123: [2, 'readUInt16LE'], 5121: [1, 'readUInt8'] };
const WIDTHS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function accessor(index) {
  const { bufferView, byteOffset = 0, componentType, type, count } = gltf.accessors[index];
  const view = gltf.bufferViews[bufferView];
  const [size, read] = READERS[componentType];
  const width = WIDTHS[type];
  const stride = view.byteStride ?? size * width;
  const start = (view.byteOffset ?? 0) + byteOffset;
  return Array.from({ length: count }, (_, row) => Array.from({ length: width }, (_, column) => blob[read](start + row * stride + column * size)));
}

const multiply = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const inverse = ([x, y, z, w]) => [-x, -y, -z, w];
const unit = (q) => q.map((value) => value / Math.hypot(...q));
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const add = (a, b) => a.map((value, index) => value + b[index]);
const scale = (a, by) => a.map((value) => value * by);
const mix = (a, b, share) => a.map((value, index) => value + (b[index] - value) * share);
const slerp = (a, b, share) => unit(mix(a, scale(b, Math.sign(dot(a, b)) || 1), share));
const turned = (q, v) => multiply(multiply(q, [...v, 0]), inverse(q)).slice(0, 3);
const mirroredTurn = ([x, y, z, w]) => [x, -y, -z, w];
const mirroredPlace = ([x, y, z]) => [-x, y, z];

const skin = gltf.skins[0];
const nameOf = (node) => gltf.nodes[node].name.split(':').at(-1);
const parentNode = new Map(gltf.nodes.flatMap((node, index) => (node.children ?? []).map((child) => [child, index])));
const order = [];
const visit = (node) => {
  if (skin.joints.includes(node)) order.push(node);
  (gltf.nodes[node].children ?? []).forEach(visit);
};
visit(gltf.scenes[0].nodes[0]);
const names = order.map(nameOf);
const parents = order.map((node) => order.indexOf(parentNode.get(node)));
const newIndex = skin.joints.map((node) => order.indexOf(node));
const partnerOf = names.map((name) => names.indexOf(name.startsWith('Left') ? name.replace('Left', 'Right') : name.replace('Right', 'Left')));

function rotationOf(m) {
  const columns = [0, 4, 8].map((start) => unit([m[start], m[start + 1], m[start + 2]]));
  const [[a, b, c], [d, e, f], [g, h, i]] = columns;
  const candidates = [1 + a - e - i, 1 - a + e - i, 1 - a - e + i, 1 + a + e + i];
  const largest = candidates.indexOf(Math.max(...candidates));
  const s = Math.sqrt(candidates[largest]) * 2;
  if (largest === 3) return [(f - h) / s, (g - c) / s, (b - d) / s, s / 4];
  if (largest === 0) return [s / 4, (b + d) / s, (g + c) / s, (f - h) / s];
  if (largest === 1) return [(b + d) / s, s / 4, (f + h) / s, (g - c) / s];
  return [(g + c) / s, (f + h) / s, s / 4, (b - d) / s];
}

const inverseBinds = accessor(skin.inverseBindMatrices);
const bind = order.map((node) => {
  const m = inverseBinds[skin.joints.indexOf(node)];
  const turn = unit(rotationOf(m));
  return { turn: inverse(turn), at: scale(turned(inverse(turn), [m[12], m[13], m[14]]), -1) };
});

const lengths = order.map((node) => gltf.nodes[node].translation ?? [0, 0, 0]);
const NODE_PARTS = { translation: 'at', rotation: 'turn' };

function framesOf(clip) {
  const count = Math.max(...clip.samplers.map((sampler) => gltf.accessors[sampler.output].count));
  const tracks = clip.channels.filter(({ target }) => NODE_PARTS[target.path] && order.includes(target.node)).map(({ target, sampler }) => ({ bone: order.indexOf(target.node), part: NODE_PARTS[target.path], keys: accessor(clip.samplers[sampler].output) }));
  return Array.from({ length: count }, (_, frame) => {
    const locals = order.map((node) => ({ turn: gltf.nodes[node].rotation ?? [0, 0, 0, 1], at: gltf.nodes[node].translation ?? [0, 0, 0] }));
    tracks.forEach(({ bone, part, keys }) => {
      locals[bone][part] = keys.length === count ? keys[frame] : keys[0];
    });
    return { hips: locals[0].at, turns: locals.map(({ turn }) => unit(turn)) };
  });
}

function placed({ hips, turns }) {
  const bones = [];
  turns.forEach((turn, bone) => {
    const parent = bones[parents[bone]];
    bones.push(parent ? { turn: multiply(parent.turn, turn), at: add(parent.at, turned(parent.turn, lengths[bone])) } : { turn, at: hips });
  });
  return bones;
}

function mirrored(pose) {
  const bones = placed(pose);
  const turns = bones.map((_, bone) => {
    const partner = partnerOf[bone];
    return multiply(mirroredTurn(multiply(bones[partner].turn, inverse(bind[partner].turn))), bind[bone].turn);
  });
  return { hips: mirroredPlace(pose.hips), turns: turns.map((turn, bone) => (parents[bone] < 0 ? turn : multiply(inverse(turns[parents[bone]]), turn))) };
}

const angle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(dot(a, b))));
const BODY_BONES = names.flatMap((name, bone) => (name.includes('Hand') ? [] : [bone]));
const apart = (a, b) => BODY_BONES.reduce((sum, bone) => sum + angle(a.turns[bone], b.turns[bone]) ** 2, 0);

function bestWindow(frames, starts, spans, target) {
  let best = { cost: Infinity };
  for (let start = starts[0]; start <= starts[1]; start++) {
    for (let span = spans[0]; span <= spans[1] && start + span < frames.length; span++) {
      const wanted = target(frames[start]);
      const cost = apart(frames[start + span], wanted);
      if (cost < best.cost) best = { cost, start, end: start + span };
    }
  }
  return best;
}

function sampled(frames, at) {
  const low = Math.min(frames.length - 1, Math.floor(at));
  const high = Math.min(frames.length - 1, low + 1);
  return { hips: mix(frames[low].hips, frames[high].hips, at - low), turns: frames[low].turns.map((turn, bone) => slerp(turn, frames[high].turns[bone], at - low)) };
}

function closed(frames, { start, end }, samples, target) {
  const last = frames[end];
  const wanted = target(frames[start]);
  const travelled = last.hips[2] - frames[start].hips[2];
  const drift = [wanted.hips[0] - last.hips[0], wanted.hips[1] - last.hips[1], 0];
  const middle = frames.slice(start, end).reduce((sum, { hips }, index) => sum + hips[2] - (travelled * index) / (end - start), 0) / (end - start);
  const poses = Array.from({ length: samples }, (_, sample) => {
    const share = sample / samples;
    const eased = share * share * (3 - 2 * share);
    const pose = sampled(frames, start + (end - start) * share);
    const hips = add(pose.hips, scale(drift, eased));
    const turns = pose.turns.map((turn, bone) => slerp(turn, multiply(turn, multiply(inverse(last.turns[bone]), wanted.turns[bone])), eased));
    return { hips: [hips[0], hips[1], hips[2] - travelled * share - middle], turns };
  });
  return { poses, travelled };
}

const clipNamed = (word) => framesOf(gltf.animations.find(({ name }) => name.includes(word)));
const same = (pose) => pose;

function sadWalk() {
  const frames = clipNamed('sad');
  const window = bestWindow(frames, [38, 66], [46, 64], mirrored);
  const half = closed(frames, window, LOOP_SAMPLES / 2, mirrored);
  console.log('sad walk', window, 'travels', half.travelled);
  return { poses: [...half.poses, ...half.poses.map(mirrored)], travelled: half.travelled * 2, seconds: (2 * (window.end - window.start)) / FRAMES_PER_SECOND };
}

function sneakyWalk() {
  const frames = clipNamed('sneaky');
  const window = bestWindow(frames, [16, 40], [62, 84], same);
  const loop = closed(frames, window, LOOP_SAMPLES, same);
  console.log('sneaky walk', window, 'travels', loop.travelled);
  return { ...loop, seconds: (window.end - window.start) / FRAMES_PER_SECOND };
}

function rise() {
  const [from, to] = RISE_FRAMES;
  const poses = clipNamed('horror').slice(from, to + 1);
  return { poses, travelled: 0, seconds: (to - from) / FRAMES_PER_SECOND };
}

const FEET = ['LeftToeBase', 'RightToeBase'].map((name) => names.indexOf(name));

function contactsOf({ poses, travelled, seconds }) {
  const places = poses.map((pose) => placed(pose));
  const perSample = seconds / poses.length;
  return poses.flatMap((_, sample) => {
    if (travelled === 0) return [1, 1];
    const feet = FEET.map((foot) => {
      const here = places[sample][foot].at;
      const next = places[(sample + 1) % poses.length][foot].at;
      return { speed: Math.abs(next[2] - here[2] + travelled / poses.length) / perSample, height: here[1] };
    });
    const down = feet.map(({ speed, height }) => (speed < CONTACT.slowest && height < CONTACT.height ? 1 : 0));
    return down.includes(1) ? down : feet.map(({ speed }) => (speed === Math.min(...feet.map((foot) => foot.speed)) ? 1 : 0));
  });
}

function smallTexture(image) {
  const view = gltf.bufferViews[gltf.images[image].bufferView];
  const { width, height, data } = jpeg.decode(blob.subarray(view.byteOffset, view.byteOffset + view.byteLength), { maxMemoryUsageInMB: 2048, useTArray: true });
  const step = width / TEXTURE_SIDE;
  const small = new Uint8Array(TEXTURE_SIDE * TEXTURE_SIDE * 4).fill(255);
  for (let y = 0; y < TEXTURE_SIDE; y++) {
    for (let x = 0; x < TEXTURE_SIDE; x++) {
      for (let channel = 0; channel < 3; channel++) {
        let sum = 0;
        for (let v = 0; v < step; v++) for (let u = 0; u < step; u++) sum += data[((y * step + v) * width + x * step + u) * 4 + channel];
        small[(y * TEXTURE_SIDE + x) * 4 + channel] = sum / (step * step);
      }
    }
  }
  if (height !== width) throw new Error('the textures are expected to be square');
  return jpeg.encode({ width: TEXTURE_SIDE, height: TEXTURE_SIDE, data: small }, JPEG_QUALITY).data;
}

const material = gltf.materials[0];
const primitive = gltf.meshes[0].primitives[0];
const [positions, normals, uvs, joints, weights] = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].map((name) => accessor(primitive.attributes[name]));
const VERTEX_BYTES = 28;
const vertices = Buffer.alloc(positions.length * VERTEX_BYTES);
positions.forEach((position, vertex) => {
  const start = vertex * VERTEX_BYTES;
  const total = weights[vertex].reduce((sum, weight) => sum + weight, 0);
  const shares = weights[vertex].map((weight) => Math.round((weight / total) * 255));
  shares[shares.indexOf(Math.max(...shares))] += 255 - shares.reduce((sum, share) => sum + share, 0);
  position.forEach((value, axis) => vertices.writeFloatLE(value * STATURE_SCALE, start + axis * 4));
  normals[vertex].forEach((value, axis) => vertices.writeInt8(Math.round(Math.max(-1, Math.min(1, value)) * 127), start + 12 + axis));
  uvs[vertex].forEach((value, axis) => vertices.writeUInt16LE(Math.round(Math.max(0, Math.min(1, value)) * 65535), start + 16 + axis * 2));
  joints[vertex].forEach((joint, slot) => vertices.writeUInt8(newIndex[joint], start + 20 + slot));
  shares.forEach((share, slot) => vertices.writeUInt8(share, start + 24 + slot));
});

const motions = { sad: sadWalk(), sneaky: sneakyWalk(), rise: rise() };
const floats = (values) => Buffer.from(new Float32Array(values).buffer);
const turnsOf = ({ poses }) => Buffer.from(new Int16Array(poses.flatMap(({ turns }) => turns.flatMap((turn) => turn.map((value) => Math.round(value * 32767))))).buffer);
const textureOf = (slot) => gltf.textures[slot.index].source;
const blocks = {
  vertices,
  indices: Buffer.from(new Uint16Array(accessor(primitive.indices).flat()).buffer),
  colour: smallTexture(textureOf(material.pbrMetallicRoughness.baseColorTexture)),
  relief: smallTexture(textureOf(material.normalTexture)),
  lengths: floats(scale(lengths.flat(), STATURE_SCALE)),
  bindTurns: floats(bind.flatMap(({ turn }) => turn)),
  bindPlaces: floats(scale(bind.flatMap(({ at }) => at), STATURE_SCALE)),
  ...Object.fromEntries(Object.entries(motions).flatMap(([name, motion]) => [[`${name}Turns`, turnsOf(motion)], [`${name}Hips`, floats(motion.poses.flatMap(({ hips }) => scale(hips, STATURE_SCALE)))], [`${name}Contacts`, Buffer.from(contactsOf(motion))]])),
};
let offset = 0;
const layout = Object.fromEntries(Object.entries(blocks).map(([name, block]) => {
  const place = [offset, block.length];
  offset += Math.ceil(block.length / 4) * 4;
  return [name, place];
}));
const header = {
  names,
  parents,
  motions: Object.fromEntries(Object.entries(motions).map(([name, { poses, travelled, seconds }]) => [name, { samples: poses.length, travelled: travelled * STATURE_SCALE, seconds }])),
  blocks: layout,
};
const text = Buffer.from(JSON.stringify(header));
const padded = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
const lengthWord = Buffer.alloc(4);
lengthWord.writeUInt32LE(padded.length);
await writeFile(outPath, Buffer.concat([lengthWord, padded, ...Object.values(blocks).map((block) => Buffer.concat([block, Buffer.alloc((4 - (block.length % 4)) % 4)]))]));
console.log(Object.fromEntries(Object.entries(blocks).map(([name, block]) => [name, block.length])));
for (const [name, motion] of Object.entries(motions)) {
  const c = contactsOf(motion);
  console.log(name, motion.seconds.toFixed(2), 's', (motion.travelled * STATURE_SCALE).toFixed(2), 'm L', c.filter((_, i) => i % 2 === 0).join(''), 'R', c.filter((_, i) => i % 2 === 1).join(''));
}
