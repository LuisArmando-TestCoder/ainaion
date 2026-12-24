/** @central Decides which bones move each vertex. The solid body is shared out by nearest bone and then spread over the surface so every joint bends softly. A strand takes over from the body along its first segment. A wing vertex follows the two nearest ribs. Every vertex ends with at most four bones. */
import { coreSegments } from './skeleton.mjs';
import { nearestOnSegment, smooth } from './vectors.mjs';
import { walkedFrom } from './welded-mesh.mjs';

const SPREAD_PASSES = 70;
const ROOT_BLEND = 0.7;
const RIB_FALLOFF = 4;
const RIB_NEAREST = 0.003;
const MOST_BONES = 4;

function nearestBone(point, segments) {
  return segments.reduce((best, { bone, from, to, girth }) => {
    const away = nearestOnSegment(point, from, to).away - girth;
    return away < best.away ? { away, bone } : best;
  }, { away: Infinity }).bone;
}

export function bodyWeights(mesh, core, isLoose) {
  const indexOf = new Map(core.map(({ name }, index) => [name, index]));
  const segments = coreSegments(core).map((segment) => ({ ...segment, bone: indexOf.get(segment.owner), girth: segment.girth ?? 0.02 }));
  const count = core.length;
  let weights = new Float32Array(mesh.points.length * count);
  mesh.points.forEach((point, vertex) => (weights[vertex * count + nearestBone(point, segments)] = 1));
  for (let pass = 0; pass < SPREAD_PASSES; pass++) {
    const next = new Float32Array(weights.length);
    mesh.neighbours.forEach((around, vertex) => {
      const heard = around.filter((other) => isLoose(vertex) || !isLoose(other));
      const own = heard.length > 0 ? 0.5 : 1;
      const each = heard.length > 0 ? 0.5 / heard.length : 0;
      for (let bone = 0; bone < count; bone++) {
        let sum = own * weights[vertex * count + bone];
        for (const other of heard) sum += each * weights[other * count + bone];
        next[vertex * count + bone] = sum;
      }
    });
    weights = next;
  }
  return mesh.points.map((_, vertex) => {
    const shares = [];
    for (let bone = 0; bone < count; bone++) if (weights[vertex * count + bone] > 1e-3) shares.push([bone, weights[vertex * count + bone]]);
    return shares;
  });
}

export function tidied(shares) {
  const merged = new Map();
  shares.forEach(([bone, weight]) => merged.set(bone, (merged.get(bone) ?? 0) + weight));
  const kept = [...merged].sort((a, b) => b[1] - a[1]).slice(0, MOST_BONES);
  const total = kept.reduce((sum, [, weight]) => sum + weight, 0);
  return kept.map(([bone, weight]) => [bone, weight / total]);
}

function alongChain({ first, segments }, place) {
  const at = Math.max(0, Math.min(segments - 1, place - 0.5));
  const low = Math.floor(at);
  const share = smooth(at - low);
  return share > 0 ? [[first + low, 1 - share], [first + low + 1, share]] : [[first + low, 1]];
}

const scaled = (shares, by) => shares.map(([bone, weight]) => [bone, weight * by]);
const heaviest = (shares) => shares.reduce((best, share) => (share[1] > best[1] ? share : best))[0];

function commonBone(vertices, weights) {
  const total = new Map();
  vertices.forEach((vertex) => weights[vertex].forEach(([bone, weight]) => total.set(bone, (total.get(bone) ?? 0) + weight)));
  return heaviest([...total]);
}

export function wholeSkin(mesh, walked, core, { wings, strands }) {
  const loose = new Set([...strands.flatMap(({ members }) => members), ...wings.flatMap(({ part }) => mesh.points.flatMap((_, vertex) => (mesh.partOf[vertex] === part && walked[vertex] > 0.004 ? [vertex] : [])))]);
  const weights = bodyWeights(mesh, core, (vertex) => loose.has(vertex));
  const bones = core.map(({ name, parent, at, limb }) => ({ name, parent: parent ? core.findIndex((bone) => bone.name === parent) : -1, at, limb }));
  const addChain = (chain, parent) => {
    const first = bones.length;
    const segments = chain.joints.length - 1;
    chain.joints.forEach((at, joint) => bones.push({ name: `${chain.name} ${joint}`, parent: joint === 0 ? parent : first + joint - 1, at, limb: joint === segments ? 'end' : chain.kind }));
    return { ...chain, first, segments };
  };
  wings.forEach(({ part, ribs }) => {
    const placed = ribs.map((rib) => {
      const armward = rib.path.slice(0, 2);
      return { ...addChain(rib, commonBone(armward, weights)), away: walkedFrom(rib.path, mesh) };
    });
    mesh.points.forEach((_, vertex) => {
      if (mesh.partOf[vertex] !== part || walked[vertex] <= 0) return;
      const near = placed.map((rib) => ({ rib, pull: 1 / (rib.away[vertex] + RIB_NEAREST) ** RIB_FALLOFF })).sort((a, b) => b.pull - a.pull).slice(0, 2);
      const total = near.reduce((sum, { pull }) => sum + pull, 0);
      const ribbed = near.flatMap(({ rib, pull }) => scaled(alongChain(rib, (walked[vertex] / rib.top) * rib.segments), pull / total));
      const taken = smooth(walked[vertex] / (0.25 * near[0].rib.top));
      weights[vertex] = tidied([...scaled(weights[vertex], 1 - taken), ...scaled(ribbed, taken)]);
    });
  });
  strands.forEach((strand) => {
    const span = strand.top - strand.root;
    const rootmost = [...strand.members].sort((a, b) => walked[a] - walked[b]).slice(0, 12);
    const chain = addChain(strand, commonBone(rootmost, weights));
    strand.members.forEach((vertex) => {
      const place = ((walked[vertex] - strand.root) / span) * chain.segments;
      const taken = smooth(place / ROOT_BLEND);
      weights[vertex] = tidied([...scaled(weights[vertex], 1 - taken), ...scaled(alongChain(chain, place), taken)]);
    });
  });
  return { bones, weights: weights.map(tidied) };
}
