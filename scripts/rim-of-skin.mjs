/** @central How far every vertex of a thin blade, such as a fin or a fluke, lies from the rim where its two faces meet. The rim runs through the places whose own faces look apart, with a cosine under `RIM.facesApart`, and only the rim of the same connected piece counts. The share goes into the fourth number of a vertex's place, 1 at `reach` body lengths or farther, and whatever is not a blade gets 1. Works on finished vertices laid out as in src/engine/math/skinned-mesh.ts. */
export const RIM = { facesApart: 0.2, bytes: 24, placeScale: 32767, limb: 11, share: 6 };

const sub = (a, b) => a.map((value, axis) => value - b[axis]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function awayFromEdge(point, [from, to]) {
  const along = sub(to, from);
  const share = Math.max(0, Math.min(1, dot(sub(point, from), along) / (dot(along, along) || 1)));
  return Math.hypot(...sub(point, from.map((value, axis) => value + along[axis] * share)));
}

function weldedPlaces(vertices) {
  const known = new Map();
  const places = [];
  const placeOf = Array.from({ length: vertices.length / RIM.bytes }, (_, vertex) => {
    const raw = [0, 2, 4].map((offset) => vertices.readInt16LE(vertex * RIM.bytes + offset));
    const key = raw.join();
    if (!known.has(key)) known.set(key, places.push(raw.map((value) => value / RIM.placeScale)) - 1);
    return known.get(key);
  });
  return { places, placeOf };
}

function piecesOf(count, triangles) {
  const leader = Array.from({ length: count }, (_, place) => place);
  const find = (place) => {
    let at = place;
    while (leader[at] !== at) {
      leader[at] = leader[leader[at]];
      at = leader[at];
    }
    return at;
  };
  triangles.forEach(([a, b, c]) => {
    leader[find(b)] = find(a);
    leader[find(c)] = find(a);
  });
  return find;
}

export function markRim(vertices, indices, isBlade, reach) {
  const { places, placeOf } = weldedPlaces(vertices);
  const isOnBlade = (vertex) => isBlade(vertices.readInt8(vertex * RIM.bytes + RIM.limb));
  const triangles = Array.from({ length: indices.length / 3 }, (_, face) => [0, 1, 2].map((corner) => indices[face * 3 + corner]))
    .filter(([first]) => isOnBlade(first))
    .map((corners) => corners.map((vertex) => placeOf[vertex]));
  const pieceOf = piecesOf(places.length, triangles);
  const facesAt = new Map();
  triangles.forEach((corners) => {
    const [a, b, c] = corners.map((place) => places[place]);
    const facing = cross(sub(b, a), sub(c, a));
    const area = Math.hypot(...facing);
    if (area < 1e-12) return;
    corners.forEach((place) => facesAt.set(place, [...(facesAt.get(place) ?? []), facing.map((value) => value / area)]));
  });
  const isOnRim = (place) => (facesAt.get(place) ?? []).some((one, index, all) => all.slice(index + 1).some((other) => dot(one, other) < RIM.facesApart));
  const rimPlaces = new Set([...facesAt.keys()].filter(isOnRim));
  const rims = new Map();
  triangles.forEach((corners) => corners.forEach((place, corner) => {
    const next = corners[(corner + 1) % 3];
    if (place > next || !rimPlaces.has(place) || !rimPlaces.has(next)) return;
    const piece = pieceOf(place);
    rims.set(piece, [...(rims.get(piece) ?? []), [places[place], places[next]]]);
  }));
  placeOf.forEach((place, vertex) => {
    const rim = isOnBlade(vertex) ? rims.get(pieceOf(place)) ?? [] : [];
    const away = rim.reduce((nearest, edge) => Math.min(nearest, awayFromEdge(places[place], edge)), reach);
    vertices.writeInt16LE(Math.round((away / reach) * RIM.placeScale), vertex * RIM.bytes + RIM.share);
  });
}
