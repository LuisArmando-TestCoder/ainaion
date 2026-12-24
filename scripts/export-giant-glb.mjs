/** @central Writes the giant's model back out as a GLB for any 3D program: its own meshes and pictures, the rebuilt skeleton, and one looping walk on flat ground with every loose part already swinging. The walk is the game's own walk, sampled, so what a 3D program shows is what the world shows. */
import { readFile } from 'node:fs/promises';
import { createGiantBody } from '../src/engine/life/giant/body.ts';
import { createLooseParts } from '../src/engine/life/giant/loose.ts';
import { GIANT, giantSpeed, strideMetres, strideSeconds } from '../src/engine/life/giant/plan.ts';
import { parseGiant } from '../src/engine/life/giant/rig.ts';
import { blendedTurn, joined, undone } from '../src/engine/math/quaternion.ts';
import { createGlb, readGlb } from './giant/glb.mjs';
import { readGiant } from './giant/read-giant.mjs';
import { cross, dot, mix, scale, sub } from './giant/vectors.mjs';

const [sourcePath, outPath] = process.argv.slice(2);
if (!sourcePath || !outPath) throw new Error('usage: node scripts/export-giant-glb.mjs <model.glb> <out.glb>');

const KEYS = 176;
const STEPS_PER_KEY = 2;
const SETTLING_STRIDES = 6;
const CLOSING_KEYS = 40;
const FLAT = 1e6;
const VERTEX_BUFFER = 34962;
const INDEX_BUFFER = 34963;

const flat = {
  metres: Infinity,
  points: [],
  at: (travelled) => {
    const angle = travelled / FLAT;
    const [up, ahead] = [[Math.sin(angle), Math.cos(angle), 0], [Math.cos(angle), -Math.sin(angle), 0]];
    return { up, ahead, right: cross(ahead, up) };
  },
};

function walkCycle(asset) {
  const body = createGiantBody(asset, flat, { under: () => ({ radius: FLAT }), waterRadius: FLAT });
  const loose = createLooseParts(asset);
  const step = strideSeconds / KEYS / STEPS_PER_KEY;
  const start = SETTLING_STRIDES * KEYS;
  const keys = [];
  loose.settle(body.pose(0, 0));
  for (let tick = 1; tick <= (start + KEYS + CLOSING_KEYS) * STEPS_PER_KEY; tick++) {
    const travelled = tick * step * giantSpeed;
    const pose = body.pose(travelled, 0);
    loose.step(pose, [0, 0, 0], step);
    const key = tick / STEPS_PER_KEY - start;
    if (!Number.isInteger(key) || key < 0) continue;
    const { up, ahead, right } = flat.at(travelled);
    const hips = sub(pose.places[0], scale(up, FLAT));
    keys.push({ hips: scale([dot(hips, ahead), dot(hips, up), dot(hips, right)], 1 / GIANT.height), turns: asset.bones.map(({ parent }, bone) => (parent < 0 ? pose.turns[bone] : joined(undone(pose.turns[parent]), pose.turns[bone]))) });
  }
  return Array.from({ length: KEYS + 1 }, (_, key) => {
    const wrapped = key % KEYS;
    const share = Math.min(1, wrapped / CLOSING_KEYS);
    const [own, next] = [keys[wrapped], keys[wrapped + KEYS]];
    if (share >= 1) return own;
    return { hips: mix(next.hips, own.hips, share), turns: own.turns.map((turn, bone) => blendedTurn([next.turns[bone], turn], [1 - share, share])) };
  });
}

const [{ gltf: original, picture }, { parts, bones, weightsOf }, asset] = await Promise.all([readGlb(sourcePath), readGiant(sourcePath), readFile('assets/giant.bin').then(parseGiant)]);
if (bones.length !== asset.bones.length) throw new Error('assets/giant.bin was made from another skeleton: run scripts/import-giant.mjs first');

const { gltf, view, accessor, write } = createGlb();
const offsets = bones.map(({ at, parent }) => (parent < 0 ? at : sub(at, bones[parent].at)));
const joints = bones.map((_, bone) => bone + 1);
const childrenOf = (bone) => bones.flatMap(({ parent }, child) => (parent === bone ? [joints[child]] : []));

gltf.images = original.images.map(({ mimeType, name }, index) => ({ name, mimeType, bufferView: view(picture({ index: original.textures.findIndex(({ source }) => source === index) })) }));
gltf.textures = original.textures;
gltf.samplers = original.samplers;
gltf.materials = original.materials;
gltf.nodes = [
  { name: 'white giant', children: [joints[0], ...parts.map((_, part) => joints.length + 1 + part)] },
  ...bones.map(({ name }, bone) => ({ name, translation: offsets[bone], ...(childrenOf(bone).length > 0 && { children: childrenOf(bone) }) })),
  ...parts.map(({ name }, part) => ({ name, mesh: part, skin: 0 })),
];
gltf.scenes = [{ nodes: [0] }];
gltf.scene = 0;
gltf.meshes = parts.map(({ name, positions, normals, uvs, indices }, part) => {
  const vertices = positions.length / 3;
  const owners = new Uint16Array(vertices * 4);
  const weights = new Float32Array(vertices * 4);
  for (let vertex = 0; vertex < vertices; vertex++) {
    const shares = weightsOf(part, vertex);
    const whole = shares.reduce((sum, [, weight]) => sum + weight, 0);
    shares.filter(([, weight]) => Math.fround(weight / whole) > 0).forEach(([bone, weight], slot) => {
      owners[vertex * 4 + slot] = bone;
      weights[vertex * 4 + slot] = weight / whole;
    });
  }
  return {
    name,
    primitives: [{
      attributes: {
        POSITION: accessor(positions, 'VEC3', { target: VERTEX_BUFFER, bounded: true }),
        NORMAL: accessor(normals, 'VEC3', { target: VERTEX_BUFFER }),
        TEXCOORD_0: accessor(uvs, 'VEC2', { target: VERTEX_BUFFER }),
        JOINTS_0: accessor(owners, 'VEC4', { target: VERTEX_BUFFER }),
        WEIGHTS_0: accessor(weights, 'VEC4', { target: VERTEX_BUFFER }),
      },
      indices: accessor(indices, 'SCALAR', { target: INDEX_BUFFER }),
      material: original.meshes[part].primitives[0].material,
    }],
  };
});
const inverseBinds = Float32Array.from(bones.flatMap(({ at }) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...scale(at, -1), 1]));
gltf.skins = [{ name: 'white giant', joints, skeleton: joints[0], inverseBindMatrices: accessor(inverseBinds, 'MAT4') }];

const cycle = walkCycle(asset);
const times = accessor(Float32Array.from(cycle, (_, key) => (key * strideSeconds) / KEYS), 'SCALAR', { bounded: true });
const samplers = [{ input: times, output: accessor(Float32Array.from(cycle.flatMap(({ hips }) => hips)), 'VEC3') }];
const channels = [{ sampler: 0, target: { node: joints[0], path: 'translation' } }];
bones.forEach((_, bone) => {
  let facing = cycle[0].turns[bone];
  const steady = cycle.flatMap(({ turns }) => {
    const turn = turns[bone];
    const side = turn.reduce((sum, value, index) => sum + value * facing[index], 0) < 0 ? -1 : 1;
    facing = turn.map((value) => value * side);
    return facing;
  });
  samplers.push({ input: times, output: accessor(Float32Array.from(steady), 'VEC4') });
  channels.push({ sampler: samplers.length - 1, target: { node: joints[bone], path: 'rotation' } });
});
gltf.animations = [{ name: 'walk', samplers, channels }];
await write(outPath);
console.log(outPath, bones.length, 'bones', `walk of ${strideSeconds.toFixed(2)} s, ${(strideMetres / GIANT.height).toFixed(3)} of its height a cycle`);
