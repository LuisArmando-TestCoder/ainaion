/** @central Turns the body plan and the strands into one list of bones. Leg joints move to the middle of the limb they sit in. Each strand becomes a chain that runs through its own middle from root to tip, and each wing gets ribs: chains that follow the longest feathers from the arm to their tips and carry the feathers between them. */
import { CORE } from './body-plan.mjs';
import { add, apart, clamp, mean, mix, nearestOnSegment, scale, sub } from './vectors.mjs';

export const STRAND = { shortest: 0.045, segment: 0.05, mostSegments: 9, slice: 0.012, bulge: 2.4, bulgeAllowance: 0.006 };
const RIB = { reaches: 0.1, tipsApart: 0.04, segments: 4, shortest: 0.008 };
const FOOT_HEIGHT = 0.03;
const WING_PARTS = { 0: 'wing right', 5: 'wing left' };
const TAIL_PART = 10;

function centredJoint(joint, mesh, isLoose) {
  if (!joint.centred) return joint.at;
  let at = joint.at;
  for (let pass = 0; pass < 4; pass++) {
    const around = mesh.points.filter((point, vertex) => !isLoose(vertex) && Math.abs(point[1] - at[1]) < 0.012 && Math.hypot(point[0] - at[0], point[2] - at[2]) < joint.centred);
    if (around.length < 6) return at;
    const box = [0, 2].map((axis) => (Math.min(...around.map((point) => point[axis])) + Math.max(...around.map((point) => point[axis]))) / 2);
    at = [box[0], at[1], box[1]];
  }
  return at;
}

export function coreBones(mesh, isLoose) {
  return CORE.map((joint) => ({ ...joint, at: centredJoint(joint, mesh, isLoose) }));
}

export function coreSegments(core) {
  const named = new Map(core.map((joint) => [joint.name, joint]));
  return core.filter(({ parent }) => parent).map(({ parent, at }) => ({ owner: parent, from: named.get(parent).at, to: at, girth: named.get(parent).girth }));
}

export function insideBody(mesh, core) {
  const segments = coreSegments(core).filter(({ girth }) => girth);
  return mesh.points.flatMap((point, vertex) => (segments.some(({ from, to, girth }) => nearestOnSegment(point, from, to).away < girth) ? [vertex] : []));
}

function slicesOf(members, walked, points, from, to) {
  const count = Math.max(2, Math.ceil((to - from) / STRAND.slice));
  const slices = Array.from({ length: count }, () => []);
  members.forEach((vertex) => {
    if (walked[vertex] < from) return;
    slices[Math.min(count - 1, Math.floor(((walked[vertex] - from) / (to - from)) * count))].push(points[vertex]);
  });
  return slices.map((slice, index) => ({ at: from + ((index + 0.5) / count) * (to - from), slice }));
}

function trueRoot({ members, root, top }, walked, points) {
  const slices = slicesOf(members, walked, points, root, top).filter(({ slice }) => slice.length > 0).reverse();
  const girths = [];
  for (const { at, slice } of slices) {
    const middle = mean(slice);
    const girth = Math.sqrt(mean(slice.map((point) => [apart(point, middle) ** 2, 0, 0]))[0]);
    const usual = [...girths].sort((a, b) => a - b)[Math.floor(girths.length / 2)] ?? girth;
    if (girths.length >= 2 && girth > usual * STRAND.bulge + STRAND.bulgeAllowance) return at + STRAND.slice / 2;
    girths.push(girth);
  }
  return root;
}

function chainThrough(line, segments) {
  return Array.from({ length: segments + 1 }, (_, joint) => {
    const place = (joint / segments) * (line.length - 1);
    const low = Math.min(line.length - 2, Math.floor(place));
    return mix(line[low], line[low + 1], place - low);
  });
}

function strandChain(strand, walked, points, name, kind) {
  const root = trueRoot(strand, walked, points);
  const slices = slicesOf(strand.members, walked, points, root, strand.top).filter(({ slice }) => slice.length > 0);
  const middles = slices.map(({ slice }) => mean(slice));
  const rootward = middles.length > 1 ? add(middles[0], scale(sub(middles[0], middles[1]), 0.5)) : middles[0];
  const line = [rootward, ...middles, points[strand.tip]];
  const segments = clamp(Math.round((strand.top - root) / STRAND.segment), 2, STRAND.mostSegments);
  return { name, kind, root, top: strand.top, tip: strand.tip, joints: chainThrough(line, segments), members: strand.members.filter((vertex) => walked[vertex] >= root) };
}

function pathToBody(tip, mesh, walked) {
  const path = [tip];
  while (walked[path.at(-1)] > 0) {
    const here = path.at(-1);
    path.push(mesh.neighbours[here].reduce((best, next) => (walked[next] + apart(mesh.points[here], mesh.points[next]) < walked[best] + apart(mesh.points[here], mesh.points[best]) || best === here ? next : best), here));
    if (path.length > 2000) throw new Error('a feather never reaches the body');
  }
  return path.reverse();
}

function evened(path, points) {
  let line = path.map((vertex) => points[vertex]);
  for (let pass = 0; pass < 12; pass++) line = line.map((point, index) => (index === 0 || index === line.length - 1 ? point : mean([line[index - 1], point, line[index + 1]])));
  return line;
}

function ribsOf(strands, wing, part, mesh, walked) {
  const tips = [];
  strands
    .filter(({ tip, top }) => mesh.partOf[tip] === part && top > RIB.reaches)
    .sort((a, b) => b.top - a.top)
    .forEach((strand) => {
      if (tips.every(({ tip }) => apart(mesh.points[tip], mesh.points[strand.tip]) > RIB.tipsApart)) tips.push(strand);
    });
  return tips.map((strand, index) => {
    const path = pathToBody(strand.tip, mesh, walked);
    return { name: `${wing} feather ${index}`, kind: 'feather', root: 0, top: strand.top, tip: strand.tip, joints: chainThrough(evened(path, mesh.points), RIB.segments), path };
  });
}

export function looseChains(findStrands, mesh, walked) {
  const all = findStrands(RIB.shortest);
  const wings = Object.entries(WING_PARTS).map(([part, wing]) => ({ part: Number(part), ribs: ribsOf(all.filter(({ root, top }) => root > 0.012 || top > 0.15), wing, Number(part), mesh, walked) }));
  const ribTips = new Set(wings.flatMap(({ ribs }) => ribs.map(({ tip }) => tip)));
  const isFoot = ({ tip }) => mesh.points[tip][1] < FOOT_HEIGHT;
  const inSheet = ({ tip, root, top }) => WING_PARTS[mesh.partOf[tip]] !== undefined && (root > 0.012 || top > 0.15);
  const strands = all
    .filter((strand) => strand.top - strand.root >= STRAND.shortest && !ribTips.has(strand.tip) && !isFoot(strand) && !inSheet(strand) && mesh.partOf[strand.tip] !== TAIL_PART)
    .map((strand, index) => strandChain(strand, walked, mesh.points, `strand ${index}`, strand.top - strand.root > 0.15 ? 'ribbon' : 'plume'))
    .filter(({ root, top }) => top - root >= STRAND.shortest * 0.8);
  return { wings, strands };
}
