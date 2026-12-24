/** @central Joins the model's twelve separate shells into one surface that can be walked over: vertices at the same place become one, and gaps between shells are bridged so that a feather is always connected to the wing it grows from. */
import { apart, cross, size, sub } from './vectors.mjs';

const WELD = 2e4;
const BRIDGE = 0.006;

export function weldedMesh(parts) {
  const placeOf = new Map();
  const points = [];
  const partOf = [];
  const welds = parts.map(({ positions }, part) => {
    const ids = new Uint32Array(positions.length / 3);
    for (let vertex = 0; vertex < ids.length; vertex++) {
      const at = [positions[vertex * 3], positions[vertex * 3 + 1], positions[vertex * 3 + 2]];
      const key = at.map((value) => Math.round(value * WELD)).join();
      if (!placeOf.has(key)) {
        placeOf.set(key, points.length);
        points.push(at);
        partOf.push(part);
      }
      ids[vertex] = placeOf.get(key);
    }
    return ids;
  });
  const faces = parts.flatMap(({ indices }, part) => Array.from({ length: indices.length / 3 }, (_, face) => [0, 1, 2].map((corner) => welds[part][indices[face * 3 + corner]])).filter(([a, b, c]) => a !== b && b !== c && a !== c));
  const neighbours = points.map(() => new Set());
  faces.forEach(([a, b, c]) => {
    [[a, b], [b, c], [c, a]].forEach(([from, to]) => {
      neighbours[from].add(to);
      neighbours[to].add(from);
    });
  });
  bridgeShells(points, neighbours);
  const areas = new Float64Array(points.length);
  faces.forEach((face) => {
    const [a, b, c] = face.map((vertex) => points[vertex]);
    const third = size(cross(sub(b, a), sub(c, a))) / 6;
    face.forEach((vertex) => (areas[vertex] += third));
  });
  return { points, partOf, welds, faces, neighbours: neighbours.map((set) => [...set]), areas };
}

function shellsOf(points, neighbours) {
  const shell = new Int32Array(points.length).fill(-1);
  let shells = 0;
  points.forEach((_, start) => {
    if (shell[start] >= 0) return;
    const waiting = [start];
    shell[start] = shells;
    while (waiting.length > 0) {
      for (const next of neighbours[waiting.pop()]) {
        if (shell[next] >= 0) continue;
        shell[next] = shells;
        waiting.push(next);
      }
    }
    shells += 1;
  });
  return shell;
}

function bridgeShells(points, neighbours) {
  const shell = shellsOf(points, neighbours);
  const cells = new Map();
  const cellOf = (at) => at.map((value) => Math.floor(value / BRIDGE));
  points.forEach((at, vertex) => {
    const key = cellOf(at).join();
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(vertex);
  });
  points.forEach((at, vertex) => {
    const [x, y, z] = cellOf(at);
    let best = { away: BRIDGE };
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      for (const other of cells.get([x + i, y + j, z + k].join()) ?? []) {
        if (shell[other] === shell[vertex]) continue;
        const away = apart(points[other], at);
        if (away < best.away) best = { away, other };
      }
    }
    if (best.other === undefined) return;
    neighbours[vertex].add(best.other);
    neighbours[best.other].add(vertex);
  });
}

export function walkedFrom(sources, { points, neighbours }) {
  const metres = new Float64Array(points.length).fill(Infinity);
  const heap = [];
  const push = (vertex, value) => {
    let at = heap.push([value, vertex]) - 1;
    while (at > 0 && heap[(at - 1) >> 1][0] > heap[at][0]) {
      [heap[at], heap[(at - 1) >> 1]] = [heap[(at - 1) >> 1], heap[at]];
      at = (at - 1) >> 1;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length === 0) return top;
    heap[0] = last;
    for (let at = 0; ;) {
      const [left, right] = [2 * at + 1, 2 * at + 2];
      let least = at;
      if (left < heap.length && heap[left][0] < heap[least][0]) least = left;
      if (right < heap.length && heap[right][0] < heap[least][0]) least = right;
      if (least === at) return top;
      [heap[at], heap[least]] = [heap[least], heap[at]];
      at = least;
    }
  };
  sources.forEach((vertex) => {
    metres[vertex] = 0;
    push(vertex, 0);
  });
  while (heap.length > 0) {
    const [value, vertex] = pop();
    if (value > metres[vertex]) continue;
    for (const next of neighbours[vertex]) {
      const through = value + apart(points[vertex], points[next]);
      if (through >= metres[next]) continue;
      metres[next] = through;
      push(next, through);
    }
  }
  return metres;
}
