/** @central Binds the skin of the hands and forearms to the finger bones and the turning forearm of src/engine/body/hand-rig.ts, in place in the mesh of one body, female or male. Run it once after import-figure.mjs. It stops if the hands are bound already. */
import { readFile, writeFile } from 'node:fs/promises';
import { BODIES } from '../src/engine/body/bodies.ts';
import { FIGURE_BONES } from '../src/engine/body/figure-rig.ts';
import { DRAWN_BONES, FINGER_FLESH, FINGERS, fingerBone, turnBone } from '../src/engine/body/hand-rig.ts';

const PATHS = { male: 'assets/figure.bin', female: 'assets/figure-female.bin' };
const [name] = process.argv.slice(2);
const path = PATHS[name];
if (!path) throw new Error(`usage: node scripts/rig-hands.mjs <${Object.keys(PATHS).join('|')}>`);
const { rest, hands } = BODIES[name];
const FALLOFF = 4;
const SMOOTHING_PASSES = 2;
const BENDS_OVER = { thumb: [0.017, 0.009, 0.007], finger: [0.011, 0.0075, 0.0065] };
const HAND_PAST_WRIST = 0.018;
const WRIST_BLEND = 0.018;
const TURN_FROM = 0.12;
const TURN_FULL = 0.88;
const PALM_FLESH = 0.014;

const sub = (a, b) => a.map((value, k) => value - b[k]);
const dot = (a, b) => a.reduce((sum, value, k) => sum + value * b[k], 0);
const unit = (a) => a.map((value) => value / Math.hypot(...a));
const smooth = (from, to, value) => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};
const segmentGap = (p, a, b) => {
  const ab = sub(b, a);
  const share = Math.min(1, Math.max(0, dot(sub(p, a), ab) / dot(ab, ab)));
  return Math.hypot(...p.map((value, k) => value - a[k] - ab[k] * share));
};

const bytes = await readFile(path);
const vertexCount = bytes.readUInt32LE(0);
const indexCount = bytes.readUInt32LE(4);
const positionsAt = 8;
const attributesAt = positionsAt + vertexCount * 12;
const indicesAt = attributesAt + vertexCount * 12;
const wide = vertexCount >= 65536;
const pointOf = (v) => [0, 1, 2].map((k) => bytes.readFloatLE(positionsAt + v * 12 + k * 4));
const indexOf = (i) => (wide ? bytes.readUInt32LE(indicesAt + i * 4) : bytes.readUInt16LE(indicesAt + i * 2));
const boneIndex = new Map(DRAWN_BONES.map((name, index) => [name, index]));
const wrist = rest.wristR;
const elbow = rest.elbowR;
const handFrom = wrist[0] + HAND_PAST_WRIST;

function onFinger(point, finger) {
  const points = hands[finger];
  const over = finger === 'thumb' ? BENDS_OVER.thumb : BENDS_OVER.finger;
  const past = [0, 1, 2].map((joint) => {
    const out = unit(sub(points[joint + 1], points[joint]));
    const into = joint === 0 ? out : unit(sub(points[joint], points[joint - 1]));
    const across = unit(out.map((value, k) => value + into[k]));
    return smooth(-over[joint], over[joint], dot(sub(point, points[joint]), across));
  });
  return { hand: 1 - past[0], phalanges: [past[0] * (1 - past[1]), past[0] * past[1] * (1 - past[2]), past[0] * past[1] * past[2]] };
}

function handShares(point, side) {
  const gaps = FINGERS.map((finger) => Math.max(0, Math.min(...[0, 1, 2].map((k) => segmentGap(point, hands[finger][k], hands[finger][k + 1]) - FINGER_FLESH[finger][k]))));
  const palmGap = Math.max(0, Math.min(...FINGERS.slice(1).map((finger) => segmentGap(point, wrist, hands[finger][0]) - PALM_FLESH)));
  const closest = Math.min(palmGap, ...gaps) + 0.002;
  const pull = (gap) => (closest / (gap + 0.002)) ** FALLOFF;
  const total = pull(palmGap) + gaps.reduce((sum, gap) => sum + pull(gap), 0);
  const shares = new Map([[`hand${side}`, pull(palmGap) / total]]);
  FINGERS.forEach((finger, index) => {
    const share = pull(gaps[index]) / total;
    const { hand, phalanges } = onFinger(point, finger);
    shares.set(`hand${side}`, shares.get(`hand${side}`) + hand * share);
    phalanges.forEach((part, phalanx) => shares.set(fingerBone(finger, phalanx, side), part * share));
  });
  return shares;
}

function armShares(point, side) {
  const hand = smooth(handFrom - WRIST_BLEND, handFrom + WRIST_BLEND, point[0]);
  const turned = smooth(TURN_FROM, TURN_FULL, (point[0] - elbow[0]) / (wrist[0] - elbow[0]));
  const shares = new Map([[`wrist${side}`, (1 - hand) * (1 - turned)], [turnBone(side), (1 - hand) * turned]]);
  if (hand > 0) handShares(point, side).forEach((share, bone) => shares.set(bone, (shares.get(bone) ?? 0) + share * hand));
  return shares;
}

const firstAt = new Map();
const welded = Int32Array.from({ length: vertexCount }, (_, v) => {
  const spot = pointOf(v).join();
  if (!firstAt.has(spot)) firstAt.set(spot, v);
  return firstAt.get(spot);
});
const isBound = Array.from({ length: vertexCount * 4 }, (_, k) => bytes[attributesAt + Math.floor(k / 4) * 12 + 4 + (k % 4)]).some((bone) => bone >= FIGURE_BONES.length);
if (isBound) throw new Error(`${path} has its hands bound already; import the figure again first`);
const FOREARM = new Set(['wrist', 'hand', 'turn', ...FINGERS.flatMap((finger) => [0, 1, 2].map((k) => `${finger}${k}`))]);
const isForearm = (bone) => FOREARM.has(DRAWN_BONES[bone].slice(0, -1));
const shares = new Map();
for (let v = 0; v < vertexCount; v++) {
  if (welded[v] !== v) continue;
  const at = attributesAt + v * 12;
  const now = [0, 1, 2, 3].map((k) => [bytes[at + 4 + k], bytes[at + 8 + k] / 255]).filter(([, weight]) => weight > 0);
  const arm = now.filter(([bone]) => isForearm(bone)).reduce((sum, [, weight]) => sum + weight, 0);
  if (arm === 0) continue;
  const [x, y, z] = pointOf(v);
  const mixed = new Map(now.filter(([bone]) => !isForearm(bone)).map(([bone, weight]) => [bone, weight]));
  armShares([Math.abs(x), y, z], x < 0 ? 'L' : 'R').forEach((share, bone) => share > 0 && mixed.set(boneIndex.get(bone), share * arm));
  shares.set(v, mixed);
}

const links = new Map([...shares.keys()].map((v) => [v, new Set()]));
for (let i = 0; i < indexCount; i += 3) {
  const corners = [0, 1, 2].map((k) => welded[indexOf(i + k)]);
  corners.forEach((a) => corners.forEach((b) => a !== b && links.get(a) && shares.has(b) && links.get(a).add(b)));
}
let smoothed = shares;
for (let pass = 0; pass < SMOOTHING_PASSES; pass++) {
  smoothed = new Map([...smoothed].map(([v, own]) => {
    const near = [...links.get(v)];
    if (near.length === 0) return [v, own];
    const next = new Map([...own].map(([bone, share]) => [bone, share / 2]));
    near.forEach((n) => smoothed.get(n).forEach((share, bone) => next.set(bone, (next.get(bone) ?? 0) + share / near.length / 2)));
    return [v, next];
  }));
}

for (let v = 0; v < vertexCount; v++) {
  const own = smoothed.get(welded[v]);
  if (!own) continue;
  const strongest = [...own].sort((a, b) => b[1] - a[1]).slice(0, 4);
  while (strongest.length < 4) strongest.push([strongest[0][0], 0]);
  const total = strongest.reduce((sum, [, share]) => sum + share, 0);
  const quantised = strongest.map(([, share]) => Math.round((share / total) * 255));
  quantised[0] += 255 - quantised.reduce((sum, value) => sum + value, 0);
  const at = attributesAt + v * 12;
  strongest.forEach(([bone], k) => {
    bytes[at + 4 + k] = bone;
    bytes[at + 8 + k] = quantised[k];
  });
}
await writeFile(path, bytes);
console.log(`${shares.size} points of skin bound to ${DRAWN_BONES.length} bones in ${path}`);
