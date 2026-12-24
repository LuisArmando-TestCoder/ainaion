/** @central Everything there is to know about the giant's model, worked out once: its shells, one welded surface, the rebuilt skeleton, and which bones move each vertex. */
import { readGlb } from './glb.mjs';
import { coreBones, insideBody, looseChains, STRAND } from './skeleton.mjs';
import { wholeSkin } from './skin.mjs';
import { strandsOf } from './strands.mjs';
import { walkedFrom, weldedMesh } from './welded-mesh.mjs';

const ON_THE_BODY = 0.004;

export async function readGiant(path) {
  const { gltf, accessor, picture } = await readGlb(path);
  const parts = gltf.meshes.map(({ name, primitives: [{ attributes, indices, material }] }) => {
    const { normalTexture, pbrMetallicRoughness } = gltf.materials[material];
    return {
      name,
      positions: accessor(attributes.POSITION),
      normals: accessor(attributes.NORMAL),
      uvs: accessor(attributes.TEXCOORD_0),
      indices: Uint32Array.from(accessor(indices)),
      colour: picture(pbrMetallicRoughness.baseColorTexture),
      relief: picture(normalTexture),
    };
  });
  const mesh = weldedMesh(parts);
  const rough = coreBones(mesh, () => false);
  const walked = walkedFrom(insideBody(mesh, rough), mesh);
  const core = coreBones(mesh, (vertex) => walked[vertex] > ON_THE_BODY);
  const chains = looseChains((shortest) => strandsOf(walked, mesh.neighbours, shortest, STRAND.shortest), mesh, walked);
  const { bones, weights } = wholeSkin(mesh, walked, core, chains);
  return { parts, mesh, bones, weightsOf: (part, vertex) => weights[mesh.welds[part][vertex]] };
}
