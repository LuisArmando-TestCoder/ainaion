/** @central Gives a coarse body more skin where it bends. Every edge near a joint that is longer than that place allows is split in the middle, its new point is laid on the curve that the normals of its two ends describe, and it takes the mean of their bone weights and texture places, so nothing moves in the bound pose but the corners grow round. An edge is split for both of its triangles at once and seams are split alike on both sides, so no crack can open. Each edge is split once and no more: cutting triangles already cut leaves slivers, and slivers catch the light as scars. FINER_JOINTS says how far around each joint and from what length an edge there is split. */
export const FINER_JOINTS = {
  roundness: 0.75,
  around: {
    shoulder: { within: 0.15, splitFrom: 0.017 },
    elbow: { within: 0.14, splitFrom: 0.013 },
    wrist: { within: 0.08, splitFrom: 0.0095 },
    chest: { within: 0.19, splitFrom: 0.021 },
    belly: { within: 0.23, splitFrom: 0.027 },
    hip: { within: 0.15, splitFrom: 0.027 },
    knee: { within: 0.11, splitFrom: 0.02 },
    ankle: { within: 0.075, splitFrom: 0.016 },
  },
};

const sub = (a, b) => a.map((value, k) => value - b[k]);
const dot = (a, b) => a.reduce((sum, value, k) => sum + value * b[k], 0);
const mean = (a, b) => a.map((value, k) => (value + b[k]) / 2);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => a.map((value) => value / (Math.hypot(...a) || 1));

function spotsOf(vertices) {
  const spots = new Map();
  return vertices.map(({ point }, vertex) => {
    const key = point.map((value) => Math.round(value * 1e5)).join();
    if (!spots.has(key)) spots.set(key, vertex);
    return spots.get(key);
  });
}

function withNormals({ vertices, triangles }) {
  const spots = spotsOf(vertices);
  const normals = new Map(spots.map((spot) => [spot, [0, 0, 0]]));
  for (const corners of triangles) {
    corners.forEach((corner, k) => {
      const [at, next, last] = [0, 1, 2].map((step) => vertices[corners[(k + step) % 3]].point);
      const [along, back] = [unit(sub(next, at)), unit(sub(last, at))];
      const wide = Math.acos(Math.max(-1, Math.min(1, dot(along, back))));
      const facing = unit(cross(along, back));
      normals.set(spots[corner], normals.get(spots[corner]).map((value, axis) => value + facing[axis] * wide));
    });
  }
  return { vertices: vertices.map((vertex, k) => ({ ...vertex, normal: unit(normals.get(spots[k])) })), triangles };
}

function onTheCurve(a, b) {
  const middle = mean(a.point, b.point);
  const laidOn = ({ point: end, normal }) => middle.map((value, k) => value - dot(sub(middle, end), normal) * normal[k]);
  const curved = mean(laidOn(a), laidOn(b));
  return middle.map((value, k) => value + (curved[k] - value) * FINER_JOINTS.roundness);
}

function splitTriangle([a, b, c], [ab, bc, ca]) {
  if (ab !== undefined && bc !== undefined && ca !== undefined) return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]];
  if (ab === undefined && bc === undefined && ca === undefined) return [[a, b, c]];
  if (ab === undefined) return splitTriangle([b, c, a], [bc, ca, ab]);
  if (bc !== undefined) return [[ab, b, bc], [a, ab, bc], [a, bc, c]];
  if (ca !== undefined) return [[a, ab, ca], [ab, b, c], [ab, c, ca]];
  return [[a, ab, c], [ab, b, c]];
}

function split({ vertices, triangles }, places) {
  const spots = spotsOf(vertices);
  const grown = [...vertices];
  const middles = new Map();
  const isLong = (a, b) => {
    const middle = mean(a, b);
    const span = Math.hypot(...sub(a, b));
    return places.some(({ at, within, splitFrom }) => span > splitFrom && Math.hypot(...sub(middle, at)) < within);
  };
  const middleOf = (one, other) => {
    const [first, second] = spots[one] < spots[other] ? [one, other] : [other, one];
    const key = `${first},${second}`;
    if (middles.has(key)) return middles.get(key);
    const [a, b] = [vertices[first], vertices[second]];
    const isSplit = isLong(vertices[spots[first]].point, vertices[spots[second]].point);
    const point = isSplit && onTheCurve(vertices[spots[first]], vertices[spots[second]]);
    middles.set(key, isSplit ? grown.push({ point, normal: unit(mean(a.normal, b.normal)), uv: mean(a.uv, b.uv), weights: mean(a.weights, b.weights) }) - 1 : undefined);
    return middles.get(key);
  };
  const cut = triangles.flatMap((corners) => splitTriangle(corners, corners.map((corner, k) => middleOf(corner, corners[(k + 1) % 3]))));
  return { vertices: grown, triangles: cut };
}

export function withFinerJoints(body, joints, mostTriangles) {
  const places = Object.entries(joints).flatMap(([name, at]) => {
    const around = FINER_JOINTS.around[name.replace(/[LR]$/, '')];
    return around ? [{ at, ...around }] : [];
  });
  const finer = split(withNormals(body), places);
  if (finer.triangles.length > mostTriangles) throw new Error(`finer joints take ${finer.triangles.length} triangles, more than ${mostTriangles}: let the edges in FINER_JOINTS stay longer`);
  return finer;
}
