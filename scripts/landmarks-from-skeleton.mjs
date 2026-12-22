/** @central Turns a model's own Mixamo skeleton into the engine's landmark file, so swapping the being is one command and no joint is placed by hand. */
import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';

const [glbPath, outPath = 'assets/figure-landmarks.json'] = process.argv.slice(2);
if (!glbPath) throw new Error('usage: node scripts/landmarks-from-skeleton.mjs <model.glb> [landmarks.json]');

const MODEL_AXES = { forward: '+z', up: '+y', right: '+x' };
const MATRIX_FLOATS = 16;

const CENTRE_LINE = { pelvis: 'Hips', belly: 'Spine', chest: 'Spine2', neck: 'Neck' };
const HEAD_BETWEEN = ['Head', 'HeadTop_End'];
const FINGERTIP = 'HandMiddle4';
const LIMB_JOINTS = { hip: 'UpLeg', knee: 'Leg', ankle: 'Foot', toe: 'Toe_End', shoulder: 'Arm', elbow: 'ForeArm', wrist: 'Hand' };
const MODEL_SIDE_OF = { L: 'Right', R: 'Left' };
const SIDE_SIGN = { L: -1, R: 1 };

function readSkeleton(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  const skin = json.skins?.[0];
  if (!skin) throw new Error(`${glbPath} carries no skeleton`);
  const accessor = json.accessors[skin.inverseBindMatrices];
  const bufferView = json.bufferViews[accessor.bufferView];
  const start = 20 + jsonLength + 8 + (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const matrices = new Float32Array(bytes.buffer.slice(bytes.byteOffset + start, bytes.byteOffset + start + accessor.count * MATRIX_FLOATS * 4));
  return new Map(skin.joints.map((node, index) => [
    json.nodes[node].name.split(':').at(-1),
    originOf(matrices.subarray(index * MATRIX_FLOATS, (index + 1) * MATRIX_FLOATS)),
  ]));
}

const determinant = (a, b, c) => a[0] * (b[1] * c[2] - b[2] * c[1]) - b[0] * (a[1] * c[2] - a[2] * c[1]) + c[0] * (a[1] * b[2] - a[2] * b[1]);

function originOf(inverseBind) {
  const column = (index) => [inverseBind[index * 4], inverseBind[index * 4 + 1], inverseBind[index * 4 + 2]];
  const [x, y, z] = [column(0), column(1), column(2)];
  const offset = column(3).map((value) => -value);
  const whole = determinant(x, y, z);
  return [determinant(offset, y, z) / whole, determinant(x, offset, z) / whole, determinant(x, y, offset) / whole];
}

const midway = (a, b) => a.map((value, axis) => (value + b[axis]) / 2);

function landmarksOf(skeleton) {
  const at = (name) => {
    const point = skeleton.get(name);
    if (!point) throw new Error(`the skeleton has no ${name} joint`);
    return point;
  };
  const middle = at(CENTRE_LINE.pelvis)[0];
  const mirrored = (name, side) => {
    const [left, right] = [at(`Left${name}`), at(`Right${name}`)];
    const across = (Math.abs(left[0] - middle) + Math.abs(right[0] - middle)) / 2;
    return [middle + across * SIDE_SIGN[side], (left[1] + right[1]) / 2, (left[2] + right[2]) / 2];
  };
  const joints = Object.fromEntries(Object.entries(CENTRE_LINE).map(([joint, name]) => [joint, at(name)]));
  joints.head = midway(at(HEAD_BETWEEN[0]), at(HEAD_BETWEEN[1]));
  for (const side of Object.keys(MODEL_SIDE_OF)) {
    for (const [joint, name] of Object.entries(LIMB_JOINTS)) joints[`${joint}${side}`] = mirrored(name, side);
    const wrist = joints[`wrist${side}`];
    const reach = Math.abs(mirrored(FINGERTIP, side)[0] - wrist[0]);
    joints[`hand${side}`] = [wrist[0] + reach * SIDE_SIGN[side], wrist[1], wrist[2]];
  }
  return joints;
}

const skeleton = readSkeleton(new Uint8Array(await readFile(glbPath)));
const landmarks = { source: basename(glbPath), modelAxes: MODEL_AXES, joints: landmarksOf(skeleton) };
await writeFile(outPath, `${JSON.stringify(landmarks, null, 2)}\n`);
console.log(`${Object.keys(landmarks.joints).length} landmarks from ${skeleton.size} skeleton joints -> ${outPath}`);
