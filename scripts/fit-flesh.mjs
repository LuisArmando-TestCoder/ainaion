/** @central Measures the skin of each body and writes src/engine/body/flesh-rounds.ts: the fewest round limbs, each fixed to one drawn bone, that hold all of the skin. A limb that is round is followed along its line; what is broad, like the trunk, is cut in slices across, each as deep as the body is there. Then the body takes the poses of POSES, and whatever vertex is a little outside makes its nearest round wider, and where more is missing a small round is put right under the skin, so none is ever blown up. Run it again when a body is imported anew: `node --experimental-strip-types scripts/fit-flesh.mjs`. */
import { readFile, writeFile } from 'node:fs/promises';
import { BODIES } from '../src/engine/body/bodies.ts';
import { FIGURE_VERTEX_BYTES, parseFigureMesh, restNormals } from '../src/engine/body/figure-mesh.ts';
import { DRAWN_BONES } from '../src/engine/body/hand-rig.ts';
import { fleshMoved, metresFrom, shareAlong } from '../src/engine/body/flesh.ts';
import { buildOf } from '../src/engine/body/anatomy.ts';
import { createSkinning, skinVertex } from '../src/engine/body/skinning.ts';
import { add, rotateAround, scale, sub } from '../src/engine/math/vec3.ts';

const SKINS = { female: 'assets/figure-female.bin', male: 'assets/figure.bin' };
const SLICE = 0.06;
const ROUND = 1.45;
const LEAST = 24;
const CLOSE = 0.0005;
const WIDENS = { worn: 0.008, bare: 0.03 };
const UNDER_SKIN = 0.035;
const FOLLOWS = { hipL: 'belly', hipR: 'belly' };

const bandsOf = (low, high, step) => Math.max(1, Math.round((high - low) / step));
const middle = (values) => (Math.min(...values) + Math.max(...values)) / 2;
const extent = (values) => Math.max(...values) - Math.min(...values);

function carriedBy(bone) {
  const side = bone.at(-1);
  if (/^(thumb|index|middle|ring|pinky)/.test(bone)) return `hand${side}`;
  if (/^hip/.test(bone)) return FOLLOWS[bone];
  return bone;
}

function skinByBone({ vertexCount, positions, attributes }) {
  const byBone = new Map();
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const k = vertex * FIGURE_VERTEX_BYTES;
    const heaviest = [0, 1, 2, 3].reduce((most, each) => (attributes[k + 8 + each] > attributes[k + 8 + most] ? each : most));
    const bone = carriedBy(DRAWN_BONES[attributes[k + 4 + heaviest]]);
    byBone.set(bone, [...(byBone.get(bone) ?? []), [...positions.subarray(vertex * 3, vertex * 3 + 3)]]);
  }
  return [...byBone].filter(([, points]) => points.length >= LEAST);
}

function roundsFor(bone, points) {
  const sizes = [0, 1, 2].map((axis) => extent(points.map((point) => point[axis])));
  const isTrunk = /^(chest|neck|belly|pelvis|head)$/.test(bone);
  const along = isTrunk ? 1 : sizes.indexOf(Math.max(...sizes));
  const [one, other] = [0, 1, 2].filter((axis) => axis !== along);
  const [wide, deep] = sizes[one] >= sizes[other] ? [one, other] : [other, one];
  const low = Math.min(...points.map((point) => point[along]));
  const count = bandsOf(low, low + sizes[along], SLICE);
  const step = sizes[along] / count;
  const slices = Array.from({ length: count }, (_, index) => points.filter((point) => Math.min(count - 1, Math.floor((point[along] - low) / step)) === index)).filter((slice) => slice.length > 0);
  const heartOf = (slice) => [0, 1, 2].map((axis) => middle(slice.map((point) => point[axis])));
  if (!isTrunk && sizes[wide] / sizes[deep] < ROUND && slices.length > 1) {
    const stations = slices.map((slice) => ({ at: heartOf(slice), radius: (extent(slice.map((point) => point[wide])) + extent(slice.map((point) => point[deep]))) / 4 }));
    return stations.slice(1).map(({ at, radius }, index) => ({ bone, from: stations[index].at, to: at, radiusFrom: stations[index].radius, radiusTo: radius }));
  }
  return slices.map((slice) => {
    const at = heartOf(slice);
    const across = extent(slice.map((point) => point[wide]));
    const radius = Math.max(Math.min(across, extent(slice.map((point) => point[deep]))), step * 0.9) / 2;
    const half = Math.max(0.001, across / 2 - radius);
    const end = (sign) => at.map((value, axis) => value + (axis === wide ? sign * half : 0));
    return { bone, from: end(-1), to: end(1), radiusFrom: radius, radiusTo: radius };
  });
}

const ARM = ['elbow', 'wrist', 'hand'];
const LEG = ['knee', 'ankle', 'toe'];
const POSES = [
  [],
  [['shoulder', ARM, [0, 0, 1], -2.4]],
  [['shoulder', ARM, [1, 0, 0], -1.5]],
  [['shoulder', ARM, [1, 0, 0], 0.8], ['hip', LEG, [1, 0, 0], 0.6]],
  [['elbow', ARM.slice(1), [1, 0, 0], -1.7]],
  [['hip', LEG, [1, 0, 0], -1.5], ['knee', LEG.slice(1), [1, 0, 0], 1.5]],
];

function bent(rest, bends) {
  const pose = { ...rest };
  for (const side of ['L', 'R']) for (const [root, joints, axis, angle] of bends) for (const joint of joints) {
    const turned = axis[2] === 1 && side === 'R' ? -angle : angle;
    pose[joint + side] = add(pose[root + side], rotateAround(sub(pose[joint + side], pose[root + side]), axis, turned));
  }
  return pose;
}

function skinPosed({ vertexCount, positions, attributes }, normals, bones) {
  return Array.from({ length: vertexCount }, (_, vertex) => {
    const k = vertex * FIGURE_VERTEX_BYTES;
    const weights = Array.from(attributes.subarray(k + 8, k + 12), (weight) => weight / 255);
    const at = [...positions.subarray(vertex * 3, vertex * 3 + 3)];
    const inward = scale([...normals.subarray(vertex * 3, vertex * 3 + 3)], -UNDER_SKIN);
    return { at: skinVertex(bones, { bones: attributes.subarray(k + 4, k + 8), weights }, at), under: { bone: carriedBy(DRAWN_BONES[attributes[k + 4 + weights.indexOf(Math.max(...weights))]]), from: add(at, inward), to: add(at, inward), radiusFrom: UNDER_SKIN, radiusTo: UNDER_SKIN } };
  });
}

function nearestRound(moved, at) {
  let [metres, index] = [Infinity, -1];
  moved.forEach((round, each) => {
    const far = metresFrom(round, at);
    if (far < metres) [metres, index] = [far, each];
  });
  return { metres, index };
}

function covering(rounds, bones, skin) {
  const grown = rounds.map((round) => ({ ...round }));
  const moved = [...fleshMoved(grown, bones)];
  const missing = skin.map((each) => ({ ...each, ...nearestRound(moved, each.at) })).filter(({ metres }) => metres > CLOSE).sort((one, other) => other.metres - one.metres);
  for (const { at, under } of missing) {
    const { metres, index } = nearestRound(moved, at);
    if (metres <= CLOSE) continue;
    if (metres > (/^(hand|toe|head)/.test(under.bone) ? WIDENS.bare : WIDENS.worn)) {
      grown.push(under);
      moved.push(...fleshMoved([under], bones));
      const left = Math.max(0, metresFrom(moved.at(-1), at));
      under.radiusFrom += left;
      under.radiusTo += left;
      moved[moved.length - 1] = { ...moved.at(-1), radiusFrom: under.radiusFrom, radiusTo: under.radiusTo };
      continue;
    }
    const share = shareAlong(moved[index], at);
    const even = metres / ((1 - share) ** 2 + share ** 2);
    grown[index].radiusFrom += even * (1 - share);
    grown[index].radiusTo += even * share;
    moved[index] = { ...moved[index], radiusFrom: grown[index].radiusFrom, radiusTo: grown[index].radiusTo };
  }
  return grown;
}

const shortly = (value) => Number(value.toFixed(4));
const written = ({ bone, from, to, radiusFrom, radiusTo }) => `    { bone: '${bone}', from: [${from.map(shortly).join(', ')}], to: [${to.map(shortly).join(', ')}], radiusFrom: ${shortly(radiusFrom)}, radiusTo: ${shortly(radiusTo)} },`;

const bodies = await Promise.all(Object.keys(BODIES).map(async (name) => {
  const mesh = parseFigureMesh(new Uint8Array(await readFile(SKINS[name])));
  const { boneDualQuaternions } = createSkinning(BODIES[name]);
  const normals = restNormals(mesh);
  const { rest } = buildOf(BODIES[name].rest);
  const rounds = POSES.reduce((grown, bends) => {
    const bones = boneDualQuaternions(bent(rest, bends));
    return covering(grown, bones, skinPosed(mesh, normals, bones));
  }, skinByBone(mesh).flatMap(([bone, points]) => roundsFor(bone, points)));
  console.log(`${name}: ${rounds.length} rounds`);
  return `  ${name}: [\n${rounds.map(written).join('\n')}\n  ],`;
}));
await writeFile('src/engine/body/flesh-rounds.ts', `/** @central How thick each body is, as round limbs fixed to its drawn bones, in the rest pose of its mesh. Written by scripts/fit-flesh.mjs from the skin itself; never by hand. */
import type { BodyName } from './bodies.ts';
import type { FleshRound } from './flesh.ts';

export const FLESH_ROUNDS: Readonly<Record<BodyName, readonly FleshRound[]>> = {
${bodies.join('\n')}
};
`);
