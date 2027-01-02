/** @central Measures the skin of each body and writes src/engine/body/flesh-rounds.ts: the fewest round limbs, each fixed to one drawn bone, that hold all of the skin. A limb that is round is followed along its line; what is broad, like the trunk, is cut in slices across, each as deep as the body is there. Then the body takes the poses of POSES, and whatever vertex is a little outside makes its nearest round wider, and where more is missing a small round is put right under the skin, so none is ever blown up. Run it again when a body is imported anew: `node --experimental-strip-types scripts/fit-flesh.mjs`. */
import { readFile, writeFile } from 'node:fs/promises';
import { BODIES } from '../src/engine/body/bodies.ts';
import { FIGURE_VERTEX_BYTES, parseFigureMesh, restNormals } from '../src/engine/body/figure-mesh.ts';
import { DRAWN_BONES } from '../src/engine/body/hand-rig.ts';
import { fleshMoved, metresFrom, shareAlong } from '../src/engine/body/flesh.ts';
import { buildOf } from '../src/engine/body/anatomy.ts';
import { createSkinning, skinVertex } from '../src/engine/body/skinning.ts';
import { add, dot, mix, rotateAround, scale, sub } from '../src/engine/math/vec3.ts';

const SKINS = { female: 'assets/figure-female.bin', male: 'assets/figure.bin' };
const SLICE = 0.06;
const ROUND = 1.45;
const LEAST = 24;
const CLOSE = 0.0005;
const CLOSE_ON_SHOULDERS = 0.003;
const closeOn = (bone) => (PROUD.bones.test(bone) ? CLOSE_ON_SHOULDERS : CLOSE);
const WIDENS = { worn: 0.008, bare: 0.03 };
const UNDER_SKIN = 0.035;
const PROUD = { bones: /^(chest|neck|shoulder)/, most: 0.01, upward: 0.2, looks: 60, below: 0.16, cell: 0.05, thinnest: 0.01, keeps: 0.92 };
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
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

function boneOf({ attributes }, vertex) {
  const k = vertex * FIGURE_VERTEX_BYTES;
  const heaviest = [0, 1, 2, 3].reduce((most, each) => (attributes[k + 8 + each] > attributes[k + 8 + most] ? each : most));
  return carriedBy(DRAWN_BONES[attributes[k + 4 + heaviest]]);
}

function skinByBone(mesh) {
  const { vertexCount, positions } = mesh;
  const byBone = new Map();
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const bone = boneOf(mesh, vertex);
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

const UPWARD = Array.from({ length: PROUD.looks }, (_, index) => {
  const up = PROUD.upward + ((1 - PROUD.upward) * (index + 0.5)) / PROUD.looks;
  const aside = Math.sqrt(1 - up * up);
  return [aside * Math.cos(index * GOLDEN), up, aside * Math.sin(index * GOLDEN)];
});

const cellOf = (at) => at.map((value) => Math.floor(value / PROUD.cell));

function skinAround(mesh, normals) {
  const cells = new Map();
  let highest = -Infinity;
  for (let vertex = 0; vertex < mesh.vertexCount; vertex++) {
    const at = [...mesh.positions.subarray(vertex * 3, vertex * 3 + 3)];
    if (PROUD.bones.test(boneOf(mesh, vertex))) highest = Math.max(highest, at[1]);
    const cell = cellOf(at).join();
    cells.set(cell, [...(cells.get(cell) ?? []), { at, out: [...normals.subarray(vertex * 3, vertex * 3 + 3)] }]);
  }
  return { cells, lowest: highest - PROUD.below };
}

function aboveSkin({ cells, lowest }, at) {
  if (at[1] < lowest) return -Infinity;
  const [x, y, z] = cellOf(at);
  let nearest = { far: Infinity };
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const k of [-1, 0, 1]) for (const each of cells.get([x + i, y + j, z + k].join()) ?? []) {
    const way = sub(at, each.at);
    const far = dot(way, way);
    if (far < nearest.far) nearest = { far, over: dot(way, each.out) };
  }
  return nearest.over ?? -Infinity;
}

function standsOver(around, { bone, from, to, radiusFrom, radiusTo }) {
  if (!PROUD.bones.test(bone)) return -Infinity;
  const shares = from === to ? [0] : [0, 0.25, 0.5, 0.75, 1];
  return Math.max(...shares.flatMap((share) => UPWARD.map((way) => aboveSkin(around, add(mix(from, to, share), scale(way, radiusFrom + (radiusTo - radiusFrom) * share))))));
}

function laidLow(around, round) {
  let lower = round;
  while (lower.radiusFrom > PROUD.thinnest && standsOver(around, lower) > PROUD.most) lower = { ...lower, radiusFrom: lower.radiusFrom * PROUD.keeps, radiusTo: lower.radiusTo * PROUD.keeps };
  return lower;
}

function roundUnder(around, { bone, skinAt, out }) {
  const sized = (radius) => {
    const heart = add(skinAt, scale(out, -radius));
    return { bone, from: heart, to: heart, radiusFrom: radius, radiusTo: radius };
  };
  let radius = UNDER_SKIN;
  while (radius > PROUD.thinnest && standsOver(around, sized(radius)) > PROUD.most) radius *= PROUD.keeps;
  return sized(radius);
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

function skinPosed(mesh, normals, bones) {
  const { vertexCount, positions, attributes } = mesh;
  return Array.from({ length: vertexCount }, (_, vertex) => {
    const k = vertex * FIGURE_VERTEX_BYTES;
    const weights = Array.from(attributes.subarray(k + 8, k + 12), (weight) => weight / 255);
    const at = [...positions.subarray(vertex * 3, vertex * 3 + 3)];
    return { at: skinVertex(bones, { bones: attributes.subarray(k + 4, k + 8), weights }, at), bone: boneOf(mesh, vertex), skinAt: at, out: [...normals.subarray(vertex * 3, vertex * 3 + 3)] };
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

function widened(round, share, metres) {
  const even = metres / ((1 - share) ** 2 + share ** 2);
  return { ...round, radiusFrom: round.radiusFrom + even * (1 - share), radiusTo: round.radiusTo + even * share };
}

function covering(rounds, bones, skin, around) {
  const grown = rounds.map((round) => ({ ...round }));
  const moved = [...fleshMoved(grown, bones)];
  const missing = skin.map((each) => ({ ...each, ...nearestRound(moved, each.at) })).filter(({ metres, bone }) => metres > closeOn(bone)).sort((one, other) => other.metres - one.metres);
  for (const vertex of missing) {
    const { at, bone } = vertex;
    const { metres, index } = nearestRound(moved, at);
    if (metres <= closeOn(bone)) continue;
    if (metres > (/^(hand|toe|head)/.test(bone) ? WIDENS.bare : WIDENS.worn) || standsOver(around, widened(grown[index], shareAlong(moved[index], at), metres)) > PROUD.most) {
      const under = roundUnder(around, vertex);
      grown.push(under);
      moved.push(...fleshMoved([under], bones));
      const left = Math.max(0, metresFrom(moved.at(-1), at));
      under.radiusFrom += left;
      under.radiusTo += left;
      moved[moved.length - 1] = { ...moved.at(-1), radiusFrom: under.radiusFrom, radiusTo: under.radiusTo };
      continue;
    }
    grown[index] = widened(grown[index], shareAlong(moved[index], at), metres);
    moved[index] = { ...moved[index], radiusFrom: grown[index].radiusFrom, radiusTo: grown[index].radiusTo };
  }
  return grown;
}

function needed(rounds, posed) {
  const holding = posed.flatMap(({ bones, skin }) => {
    const moved = fleshMoved(rounds, bones);
    return skin.map(({ at, bone }) => moved.flatMap((round, index) => (metresFrom(round, at) <= closeOn(bone) ? [index] : []))).filter((holders) => holders.length > 0);
  });
  const left = new Set(rounds.keys());
  const byHolder = rounds.map((_, index) => holding.filter((holders) => holders.includes(index)));
  const bySize = [...rounds.keys()].sort((one, other) => byHolder[one].length - byHolder[other].length);
  for (const index of bySize) if (byHolder[index].every((holders) => holders.some((holder) => holder !== index && left.has(holder)))) left.delete(index);
  return rounds.filter((_, index) => left.has(index));
}

const shortly = (value) => Number(value.toFixed(4));
const written = ({ bone, from, to, radiusFrom, radiusTo }) => `    { bone: '${bone}', from: [${from.map(shortly).join(', ')}], to: [${to.map(shortly).join(', ')}], radiusFrom: ${shortly(radiusFrom)}, radiusTo: ${shortly(radiusTo)} },`;

const bodies = await Promise.all(Object.keys(BODIES).map(async (name) => {
  const mesh = parseFigureMesh(new Uint8Array(await readFile(SKINS[name])));
  const { boneDualQuaternions } = createSkinning(BODIES[name]);
  const normals = restNormals(mesh);
  const { rest } = buildOf(BODIES[name].rest);
  const around = skinAround(mesh, normals);
  const posed = POSES.map((bends) => {
    const bones = boneDualQuaternions(bent(rest, bends));
    return { bones, skin: skinPosed(mesh, normals, bones) };
  });
  const laid = skinByBone(mesh).flatMap(([bone, points]) => roundsFor(bone, points)).map((round) => laidLow(around, round));
  const rounds = needed(posed.reduce((grown, { bones, skin }) => covering(grown, bones, skin, around), laid), posed);
  console.log(`${name}: ${rounds.length} rounds, at most ${(Math.max(...rounds.map((round) => standsOver(around, round))) * 1000).toFixed(0)} mm over the shoulders`);
  return `  ${name}: [\n${rounds.map(written).join('\n')}\n  ],`;
}));
await writeFile('src/engine/body/flesh-rounds.ts', `/** @central How thick each body is, as round limbs fixed to its drawn bones, in the rest pose of its mesh. Written by scripts/fit-flesh.mjs from the skin itself; never by hand. */
import type { BodyName } from './bodies.ts';
import type { FleshRound } from './flesh.ts';

export const FLESH_ROUNDS: Readonly<Record<BodyName, readonly FleshRound[]>> = {
${bodies.join('\n')}
};
`);
