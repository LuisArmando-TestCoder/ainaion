/** @central Fits a garment model onto the being, offline. It scales the coat to the body, lowers the body's arms into the coat's sleeves, pushes the cloth clear of the skin, binds every vertex to the skeleton by region (sleeves found by flood fill from the cuffs), and writes the coat back in the body's arms-out rest pose so the body's own bones move it. */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseBinary } from 'fbx-parser';
import { FIGURE_BONES, FIGURE_REST } from '../src/engine/body/figure-rig.ts';
import { parseFigureMesh, restNormals } from '../src/engine/body/figure-mesh.ts';

const FIT = {
  scale: 1.25,
  shoulderSeam: 0.9,
  seamAboveShoulder: 0.075,
  chestSlice: 0.8,
  cuffBand: [0.49, 0.53],
  cuffBeyond: 0.17,
  sleeveSeedRadius: 0.075,
  sleeveRadius: 0.078,
  sleeveWidensFrom: 0.35,
  sleeveWideRadius: 0.14,
  sleeveFrom: 0.12,
  sleeveBoundFrom: 0.1,
  sleeveBoundBy: 0.3,
  elbowBlend: 0.08,
  regionBlend: 0.06,
  shoulderFrom: 0.06,
  shoulderBy: 0.16,
  room: 0.014,
  frontBands: 48,
  sideSeam: 1.4,
  armholeFrom: 0.8,
  armholeBy: 1.05,
  frontOverlap: 0.06,
  overlapLift: 0.03,
  collarOpensFrom: 1.3,
  collarOpensBy: 1.42,
  roomSearch: 0.12,
  tailorSearch: 0.2,
  loosest: 0.03,
  takenIn: 0.7,
  tailorFrom: -0.05,
  tailorBy: 0.12,
  roomPasses: 2,
  weightPasses: 5,
  weightSmoothing: 0.5,
  skirtFrom: 0.02,
  skirtBy: -0.18,
};

const [folder, figurePath = 'assets/figure.bin', outPath = 'assets/coat.bin'] = process.argv.slice(2);
if (!folder) throw new Error('usage: node --experimental-strip-types scripts/import-coat.mjs <folder holding the .fbx> [figure.bin] [coat.bin]');

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a) => Math.hypot(a[0], a[1], a[2]);
const normalize = (a) => scale(a, 1 / (length(a) || 1));
const smoothstep = (from, to, value) => {
  const share = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};
const at = (array, index) => [array[index * 3], array[index * 3 + 1], array[index * 3 + 2]];
const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const apply = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const blend = (m, share) => m.map((value, cell) => value * share + IDENTITY[cell] * (1 - share));

function inverse(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map((value) => value / det);
}

function swing(from, to) {
  const axis = cross(from, to);
  const sine = length(axis);
  const cosine = dot(from, to);
  const [x, y, z] = scale(axis, 1 / sine);
  const k = 1 - cosine;
  return [cosine + x * x * k, x * y * k - z * sine, x * z * k + y * sine, y * x * k + z * sine, cosine + y * y * k, y * z * k - x * sine, z * x * k - y * sine, z * y * k + x * sine, cosine + z * z * k];
}

async function readCoat() {
  const name = (await readdir(folder)).find((file) => file.endsWith('.fbx'));
  const fbx = parseBinary(await readFile(join(folder, name)));
  const geometry = fbx.find((node) => node.name === 'Objects').nodes.find((node) => node.name === 'Geometry');
  const child = (label) => geometry.nodes.find((node) => node.name === label).props[0];
  const upright = child('Vertices');
  const triangles = [];
  let polygon = [];
  for (const index of child('PolygonVertexIndex')) {
    polygon.push(index < 0 ? ~index : index);
    if (index >= 0) continue;
    for (let corner = 1; corner + 1 < polygon.length; corner++) triangles.push(polygon[0], polygon[corner], polygon[corner + 1]);
    polygon = [];
  }
  const model = Array.from({ length: upright.length / 3 }, (_, vertex) => [upright[vertex * 3], upright[vertex * 3 + 2], -upright[vertex * 3 + 1]]);
  return { model, triangles };
}

function middleOf(points, axis, keep) {
  const kept = points.filter(keep).map((point) => point[axis]);
  return (Math.min(...kept) + Math.max(...kept)) / 2;
}

function welded(points) {
  const first = new Map();
  return points.map((point, vertex) => {
    const key = point.map((value) => Math.round(value * 1e5)).join(',');
    if (!first.has(key)) first.set(key, vertex);
    return first.get(key);
  });
}

function neighbours(triangles, weld, count) {
  const sets = Array.from({ length: count }, () => new Set());
  for (let t = 0; t < triangles.length; t += 3) {
    const corners = [weld[triangles[t]], weld[triangles[t + 1]], weld[triangles[t + 2]]];
    corners.forEach((corner) => corners.forEach((other) => other !== corner && sets[corner].add(other)));
  }
  return sets;
}

const SIDES = ['L', 'R'];
const ARM_BONES = (side) => [`elbow${side}`, `wrist${side}`, `hand${side}`].map((bone) => FIGURE_BONES.indexOf(bone));
const bone = (name) => FIGURE_BONES.indexOf(name);

const figure = parseFigureMesh(new Uint8Array(await readFile(figurePath)));
const coat = await readCoat();

const middleX = middleOf(coat.model, 0, (point) => Math.abs(point[1] - FIT.shoulderSeam) < 0.015);
const shoulderY = (FIGURE_REST.shoulderL[1] + FIGURE_REST.shoulderR[1]) / 2;
const hemY = shoulderY + FIT.seamAboveShoulder - FIT.shoulderSeam * FIT.scale;
const chestY = hemY + FIT.chestSlice * FIT.scale;
const bodyPoints = Array.from({ length: figure.vertexCount }, (_, vertex) => at(figure.positions, vertex));
const bodyChestZ = middleOf(bodyPoints, 2, (point) => Math.abs(point[1] - chestY) < 0.02 && Math.abs(point[0]) < 0.1);
const coatChestZ = middleOf(coat.model, 2, (point) => Math.abs(point[1] - FIT.chestSlice) < 0.015 && Math.abs(point[0] - middleX) < 0.1) * FIT.scale;
const worn = coat.model.map((point) => [(point[0] - middleX) * FIT.scale, point[1] * FIT.scale + hemY, point[2] * FIT.scale + bodyChestZ - coatChestZ]);

const arms = Object.fromEntries(SIDES.map((side) => {
  const shoulder = FIGURE_REST[`shoulder${side}`];
  const sign = Math.sign(shoulder[0]);
  const cuffVertices = worn.filter((_, vertex) => {
    const model = coat.model[vertex];
    return model[1] > FIT.cuffBand[0] && model[1] < FIT.cuffBand[1] && (model[0] - middleX) * sign > FIT.cuffBeyond;
  });
  const cuff = scale(cuffVertices.reduce(add, [0, 0, 0]), 1 / cuffVertices.length);
  const lowered = swing(normalize(sub(FIGURE_REST[`wrist${side}`], shoulder)), normalize(sub(cuff, shoulder)));
  const upper = length(sub(FIGURE_REST[`elbow${side}`], shoulder));
  const fore = length(sub(FIGURE_REST[`wrist${side}`], FIGURE_REST[`elbow${side}`]));
  return [side, { shoulder, cuff, lowered, elbowAt: upper / (upper + fore) }];
}));

function alongSleeve(point, arm) {
  const span = sub(arm.cuff, arm.shoulder);
  const share = dot(sub(point, arm.shoulder), span) / dot(span, span);
  const clamped = Math.max(0, Math.min(1.08, share));
  return { share, away: length(sub(point, add(arm.shoulder, scale(span, clamped)))) };
}

const weld = welded(worn);
const links = neighbours(coat.triangles, weld, worn.length);

function sleeveOf(arm) {
  const measured = worn.map((point) => alongSleeve(point, arm));
  const inside = new Set(worn.map((_, vertex) => vertex).filter((vertex) => measured[vertex].share > 0.9 && measured[vertex].away < FIT.sleeveSeedRadius).map((vertex) => weld[vertex]));
  const open = [...inside];
  while (open.length > 0) {
    for (const next of links[open.pop()]) {
      if (inside.has(next) || measured[next].away >= (measured[next].share < FIT.sleeveWidensFrom ? FIT.sleeveRadius : FIT.sleeveWideRadius) || measured[next].share <= FIT.sleeveFrom) continue;
      inside.add(next);
      open.push(next);
    }
  }
  const settled = new Set([...inside].filter((vertex) => [...links[vertex]].filter((near) => inside.has(near)).length * 2 >= links[vertex].size));
  return { measured, inside: settled };
}

const sleeves = Object.fromEntries(SIDES.map((side) => [side, sleeveOf(arms[side])]));

function regionWeights(point, vertex) {
  const weights = FIGURE_BONES.map(() => 0);
  for (const side of SIDES) {
    if (!sleeves[side].inside.has(weld[vertex])) continue;
    const { share } = sleeves[side].measured[vertex];
    const bound = smoothstep(FIT.sleeveBoundFrom, FIT.sleeveBoundBy, share);
    const fore = smoothstep(arms[side].elbowAt - FIT.elbowBlend, arms[side].elbowAt + FIT.elbowBlend, share);
    weights[bone(`elbow${side}`)] = bound * (1 - fore);
    weights[bone(`wrist${side}`)] = bound * fore;
    weights[bone(`shoulder${side}`)] = 1 - bound;
    return weights;
  }
  const y = point[1];
  const overPelvis = smoothstep(FIGURE_REST.pelvis[1] - FIT.regionBlend, FIGURE_REST.pelvis[1] + FIT.regionBlend, y);
  const overBelly = smoothstep(FIGURE_REST.belly[1] - FIT.regionBlend, FIGURE_REST.belly[1] + FIT.regionBlend, y);
  const overChest = smoothstep(FIGURE_REST.chest[1] - FIT.regionBlend, FIGURE_REST.chest[1] + FIT.regionBlend, y);
  const aside = smoothstep(FIT.shoulderFrom, FIT.shoulderBy, Math.abs(point[0]));
  const side = point[0] * FIGURE_REST.shoulderL[0] > 0 ? 'L' : 'R';
  weights[bone('hipL')] = (1 - overPelvis) / 2;
  weights[bone('hipR')] = (1 - overPelvis) / 2;
  weights[bone('belly')] = overPelvis * (1 - overBelly);
  weights[bone('chest')] = overBelly * (1 - overChest);
  weights[bone('neck')] = overChest * (1 - aside);
  weights[bone(`shoulder${side}`)] = overChest * aside;
  return weights;
}

function diffused(raw) {
  let current = raw;
  for (let pass = 0; pass < FIT.weightPasses; pass++) {
    current = current.map((own, vertex) => {
      const near = [...links[weld[vertex]]];
      if (near.length === 0) return own;
      return own.map((value, index) => (1 - FIT.weightSmoothing) * value + (FIT.weightSmoothing * near.reduce((sum, other) => sum + current[other][index], 0)) / near.length);
    });
  }
  return current.map((_, vertex) => current[weld[vertex]]);
}

function strongest(weights) {
  const bones = weights.map((_, index) => index).sort((a, b) => weights[b] - weights[a]).slice(0, 4);
  const total = bones.reduce((sum, index) => sum + weights[index], 0);
  const quantised = bones.map((index) => Math.round((weights[index] / total) * 255));
  quantised[0] += 255 - quantised.reduce((sum, value) => sum + value, 0);
  return { bones, weights: quantised };
}

const armShare = (influence, side) => influence.bones.reduce((sum, index, k) => sum + (ARM_BONES(side).includes(index) ? influence.weights[k] / 255 : 0), 0);

function armsLowered(point, influence) {
  return SIDES.reduce((moved, side) => {
    const share = armShare(influence, side);
    return share === 0 ? moved : add(arms[side].shoulder, apply(blend(arms[side].lowered, share), sub(moved, arms[side].shoulder)));
  }, point);
}

function armsRaised(point, influence) {
  return SIDES.reduce((moved, side) => {
    const share = armShare(influence, side);
    return share === 0 ? moved : add(arms[side].shoulder, apply(inverse(blend(arms[side].lowered, share)), sub(moved, arms[side].shoulder)));
  }, point);
}

const bodyInfluence = (vertex) => ({ bones: Array.from(figure.attributes.subarray(vertex * 12 + 4, vertex * 12 + 8)), weights: Array.from(figure.attributes.subarray(vertex * 12 + 8, vertex * 12 + 12)) });
const loweredBody = bodyPoints.map((point, vertex) => armsLowered(point, bodyInfluence(vertex)));
const loweredNormals = restNormals({ ...figure, positions: Float32Array.from(loweredBody.flat()) });

function nearestSkin(point, within) {
  let nearest = -1;
  let closest = within ** 2;
  for (let vertex = 0; vertex < loweredBody.length; vertex++) {
    const body = loweredBody[vertex];
    const span = (point[0] - body[0]) ** 2 + (point[1] - body[1]) ** 2 + (point[2] - body[2]) ** 2;
    if (span < closest) [closest, nearest] = [span, vertex];
  }
  if (nearest < 0) return null;
  const outward = at(loweredNormals, nearest);
  return { outward, room: dot(sub(point, loweredBody[nearest]), outward) };
}

function clearOfBody(points) {
  let pushed = 0;
  const cleared = points.map((point) => {
    const skin = nearestSkin(point, FIT.roomSearch);
    if (skin === null || skin.room >= FIT.room) return point;
    pushed++;
    return add(point, scale(skin.outward, FIT.room - skin.room));
  });
  return { cleared, pushed };
}

function tailored(points) {
  return points.map((point) => {
    const skin = nearestSkin(point, FIT.tailorSearch);
    if (skin === null || skin.room <= FIT.loosest) return point;
    const aboveTheSkirt = smoothstep(FIGURE_REST.pelvis[1] + FIT.tailorFrom, FIGURE_REST.pelvis[1] + FIT.tailorBy, point[1]);
    return sub(point, scale(skin.outward, (skin.room - FIT.loosest) * FIT.takenIn * aboveTheSkirt));
  });
}

const isSleeve = (vertex) => SIDES.some((side) => sleeves[side].inside.has(weld[vertex]));
const aroundTheHips = (point) => Math.atan2(point[0], point[2] - FIGURE_REST.pelvis[2]);
const bandOf = (height) => Math.max(0, Math.min(FIT.frontBands - 1, Math.floor(((height - hemY) / FIT.scale) * FIT.frontBands)));

function frontOpening(points) {
  const open = SIDES.map(() => Array.from({ length: FIT.frontBands }, () => Math.PI / 2));
  points.forEach((point, vertex) => {
    if (isSleeve(vertex)) return;
    const angle = aroundTheHips(point);
    const side = angle < 0 ? 0 : 1;
    open[side][bandOf(point[1])] = Math.min(open[side][bandOf(point[1])], Math.abs(angle));
  });
  return open;
}

function buttoned(points) {
  const open = frontOpening(points);
  return points.map((point, vertex) => {
    if (isSleeve(vertex)) return point;
    const angle = aroundTheHips(point);
    const side = angle < 0 ? 0 : 1;
    const gap = open[side][bandOf(point[1])];
    const fixedFrom = FIT.sideSeam + (Math.PI - FIT.sideSeam) * (1 - smoothstep(FIT.armholeFrom, FIT.armholeBy, point[1]));
    const reach = Math.max(fixedFrom, gap + FIT.sideSeam / 2);
    if (Math.abs(angle) >= reach) return point;
    const overlap = side === 0 ? FIT.frontOverlap : 0;
    const closedTo = -overlap + ((Math.abs(angle) - gap) / (reach - gap)) * (reach + overlap);
    const closing = 1 - smoothstep(FIT.collarOpensFrom, FIT.collarOpensBy, point[1]);
    const turned = (Math.abs(angle) + (closedTo - Math.abs(angle)) * closing) * Math.sign(angle || 1);
    const radius = Math.hypot(point[0], point[2] - FIGURE_REST.pelvis[2]) * (1 + (side === 0 ? FIT.overlapLift * closing * (1 - Math.abs(closedTo) / reach) : 0));
    return [Math.sin(turned) * radius, point[1], Math.cos(turned) * radius + FIGURE_REST.pelvis[2]];
  });
}

let fitted = tailored(buttoned(worn));
const pushes = [];
for (let pass = 0; pass < FIT.roomPasses; pass++) {
  const { cleared, pushed } = clearOfBody(fitted);
  fitted = cleared;
  pushes.push(pushed);
}

const influences = diffused(worn.map(regionWeights)).map(strongest);
const rest = fitted.map((point, vertex) => armsRaised(point, influences[vertex]));
const positions = Float32Array.from(rest.flat());
const attributes = new Uint8Array(worn.length * 12);
rest.forEach((point, vertex) => {
  const sleeved = SIDES.some((side) => sleeves[side].inside.has(weld[vertex]));
  const skirt = sleeved ? 0 : smoothstep(FIGURE_REST.pelvis[1] + FIT.skirtFrom, FIGURE_REST.pelvis[1] + FIT.skirtBy, point[1]);
  attributes.set([Math.round(skirt * 255), 0, 0, 255, ...influences[vertex].bones, ...influences[vertex].weights], vertex * 12);
});
const header = new Uint32Array([worn.length, coat.triangles.length]);
const indices = worn.length < 65536 ? Uint16Array.from(coat.triangles) : Uint32Array.from(coat.triangles);
const padding = new Uint8Array((4 - (indices.byteLength % 4)) % 4);
await writeFile(outPath, Buffer.concat([header, positions, attributes, indices, padding].map((part) => Buffer.from(part.buffer, part.byteOffset, part.byteLength))));
console.log(`${worn.length} vertices, ${coat.triangles.length / 3} triangles; hem at ${hemY.toFixed(2)} m, collar at ${(hemY + FIT.scale).toFixed(2)} m; sleeves ${SIDES.map((side) => `${side} ${sleeves[side].inside.size}`).join(', ')} welded vertices; pushed clear of the body ${pushes.join(' then ')}`);
