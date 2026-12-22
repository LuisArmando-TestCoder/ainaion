/** @central Turns the animated model's own walk and run clips into the arm-swing and leg-swing tables the gait reads: one cycle of each clip, starting where the left foot lands ahead, as unit directions of the upper arm, forearm and hand in the body's frame (x right, y up, z forward), and the swinging foot's path as how far along the step it is and how high it is lifted in leg lengths. Run as `node scripts/import-gait-clips.mjs model.glb`. */
import { readFile, writeFile } from 'node:fs/promises';

const SAMPLES = 32;
const SWING_SAMPLES = 16;
const CLIPS = ['walk', 'run'];
const PREFIX = 'mixamorig:';
const ARM_BONES = { upperArm: ['Arm', 'ForeArm'], foreArm: ['ForeArm', 'Hand'], hand: ['Hand', 'HandMiddle4'] };
const SIDES = { L: 'Left', R: 'Right' };
const OUT = new URL('../src/engine/anim/gait-clips.ts', import.meta.url);

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = (a) => scale(a, 1 / Math.hypot(...a));
const times = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];

function turned(q, v) {
  const u = [q[0], q[1], q[2]];
  const t = scale(cross(u, v), 2);
  return add(v, add(scale(t, q[3]), cross(u, t)));
}

function composed(a, b) {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
}

function readGlb(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  const binStart = 20 + jsonLength + 8;
  const floats = (accessorIndex) => {
    const accessor = json.accessors[accessorIndex];
    const bufferView = json.bufferViews[accessor.bufferView];
    const width = { SCALAR: 1, VEC3: 3, VEC4: 4 }[accessor.type];
    const start = binStart + (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const stride = bufferView.byteStride ?? width * 4;
    return Array.from({ length: accessor.count }, (_, row) => Array.from({ length: width }, (_, column) => view.getFloat32(start + row * stride + column * 4, true)));
  };
  return { json, floats };
}

function keyedAt(times, values, seconds, blend) {
  const after = times.findIndex((time) => time[0] >= seconds);
  if (after <= 0) return values[after === 0 ? 0 : values.length - 1];
  const share = (seconds - times[after - 1][0]) / (times[after][0] - times[after - 1][0]);
  return blend(values[after - 1], values[after], share);
}

const mixed = (a, b, share) => a.map((value, index) => value + (b[index] - value) * share);
const mixedTurn = (a, b, share) => normalize4(mixed(a, dot4(a, b) < 0 ? b.map((value) => -value) : b, share));
const dot4 = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const normalize4 = (q) => q.map((value) => value / Math.hypot(...q));

function clipReader(model, name) {
  const { json, floats } = model;
  const animation = json.animations.find((candidate) => candidate.name === name);
  const tracks = new Map();
  for (const channel of animation.channels) {
    const sampler = animation.samplers[channel.sampler];
    tracks.set(`${channel.target.node}/${channel.target.path}`, { times: floats(sampler.input), values: floats(sampler.output) });
  }
  const parents = new Map();
  json.nodes.forEach((node, index) => (node.children ?? []).forEach((child) => parents.set(child, index)));
  const duration = Math.max(...[...tracks.values()].map((track) => track.times.at(-1)[0]));
  const local = (index, path, fallback, blend, seconds) => {
    const track = tracks.get(`${index}/${path}`);
    return track ? keyedAt(track.times, track.values, seconds, blend) : (json.nodes[index][path] ?? fallback);
  };
  const placed = (index, seconds) => {
    const own = { at: local(index, 'translation', [0, 0, 0], mixed, seconds), turn: local(index, 'rotation', [0, 0, 0, 1], mixedTurn, seconds), size: local(index, 'scale', [1, 1, 1], mixed, seconds) };
    if (!parents.has(index)) return own;
    const parent = placed(parents.get(index), seconds);
    return { at: add(parent.at, turned(parent.turn, times(parent.size, own.at))), turn: composed(parent.turn, own.turn), size: times(parent.size, own.size) };
  };
  const nodeNamed = (bone) => json.nodes.findIndex((node) => node.name === PREFIX + bone);
  return { duration, jointAt: (bone, seconds) => placed(nodeNamed(bone), seconds).at };
}

function bodyFrame(clip, seconds) {
  const hips = clip.jointAt('Hips', seconds);
  const right = normalize(sub(clip.jointAt('RightUpLeg', seconds), clip.jointAt('LeftUpLeg', seconds)));
  const rising = sub(clip.jointAt('Spine2', seconds), hips);
  return { hips, right, rising };
}

function steadyFrame(clip) {
  const frames = Array.from({ length: SAMPLES }, (_, index) => bodyFrame(clip, (clip.duration * index) / SAMPLES));
  const mean = (pick) => frames.map(pick).reduce(add).map((value) => value / frames.length);
  const up = [0, 1, 0];
  const across = mean((frame) => frame.right);
  const right = normalize(sub(across, scale(up, dot(across, up))));
  return { right, up, forward: cross(up, right) };
}

function cyclesIn(clip, frame) {
  const FINE = 240;
  const ahead = Array.from({ length: FINE }, (_, index) => {
    const seconds = (clip.duration * index) / FINE;
    return dot(sub(clip.jointAt('LeftFoot', seconds), clip.jointAt('Hips', seconds)), frame.forward);
  });
  const middle = (Math.max(...ahead) + Math.min(...ahead)) / 2;
  const rises = ahead.filter((value, index) => value >= middle && ahead[(index + FINE - 1) % FINE] < middle).length;
  const cycles = Math.max(1, rises);
  const period = clip.duration / cycles;
  const first = Math.round(FINE / cycles);
  const landsAt = ahead.slice(0, first).reduce((best, value, index) => (value > ahead[best] ? index : best), 0);
  return { cycles, period, start: (clip.duration * landsAt) / FINE };
}

function armSwing(clip) {
  const frame = steadyFrame(clip);
  const { cycles, period, start } = cyclesIn(clip, frame);
  const inBody = (v) => [dot(v, frame.right), dot(v, frame.up), dot(v, frame.forward)];
  const bone = (side, [from, to], seconds) => inBody(normalize(sub(clip.jointAt(SIDES[side] + to, seconds), clip.jointAt(SIDES[side] + from, seconds)))).map((value) => Number(value.toFixed(4)));
  const cycle = (side, ends) => Array.from({ length: SAMPLES }, (_, index) => bone(side, ends, (start + (period * index) / SAMPLES) % clip.duration));
  const table = Object.fromEntries(Object.entries(ARM_BONES).map(([name, ends]) => [name, { L: cycle('L', ends), R: cycle('R', ends) }]));
  return { cycles, period, table };
}

function legSwing(clip) {
  const frame = steadyFrame(clip);
  const { period, start } = cyclesIn(clip, frame);
  const FINE = 240;
  const at = (index) => (start + (period * index) / FINE) % clip.duration;
  const foot = Array.from({ length: FINE + 1 }, (_, index) => {
    const reach = sub(clip.jointAt('LeftFoot', at(index)), clip.jointAt('Hips', at(index)));
    return { ahead: dot(reach, frame.forward), high: clip.jointAt('LeftFoot', at(index))[1] };
  });
  const leg = Math.hypot(...sub(clip.jointAt('LeftLeg', 0), clip.jointAt('LeftUpLeg', 0))) + Math.hypot(...sub(clip.jointAt('LeftFoot', 0), clip.jointAt('LeftLeg', 0)));
  const leaves = foot.reduce((best, value, index) => (value.ahead < foot[best].ahead ? index : best), 0);
  const swing = Array.from({ length: SWING_SAMPLES + 1 }, (_, index) => foot[Math.round(leaves + ((FINE - leaves) * index) / SWING_SAMPLES)]);
  const [first, last] = [swing[0], swing.at(-1)];
  const share = (index) => index / SWING_SAMPLES;
  return {
    swingShare: Number((1 - leaves / FINE).toFixed(4)),
    forward: swing.map((value, index) => Number((index === SWING_SAMPLES ? 1 : (value.ahead - first.ahead) / (last.ahead - first.ahead)).toFixed(4))),
    lift: swing.map((value, index) => Number((Math.max(0, value.high - (first.high + (last.high - first.high) * share(index))) / leg).toFixed(4))),
  };
}

const model = readGlb(new Uint8Array(await readFile(process.argv[2])));
const swings = Object.fromEntries(CLIPS.map((name) => [name, armSwing(clipReader(model, name))]));
const legs = Object.fromEntries(CLIPS.map((name) => [name, legSwing(clipReader(model, name))]));
const tables = Object.fromEntries(CLIPS.map((name) => [name, swings[name].table]));
const header = "/** @central One cycle each of the animated model's own walk and run clips, as the directions its arm bones point in the body's frame, starting where the left foot lands ahead, and the path its swinging foot takes from leaving the ground to landing. Generated by scripts/import-gait-clips.mjs; change the clips there, not here. */\n";
await writeFile(OUT, `${header}export const GAIT_CLIP_SAMPLES = ${SAMPLES};\n\nexport const GAIT_CLIPS = ${JSON.stringify(tables)} as const;\n\nexport const GAIT_CLIP_SWINGS = ${JSON.stringify(legs)} as const;\n`);
CLIPS.forEach((name) => console.log(`${name}: ${swings[name].cycles} cycles of ${swings[name].period.toFixed(3)} s`));
