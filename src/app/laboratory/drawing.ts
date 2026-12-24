/** @central The flat drawing of a molecule in fine white lines, for a page that cannot draw it turning. It is seen from the side that shows most of it. Nearer atoms cover farther ones. */
import { elementOf, type Molecule, type Place } from '../../engine/matter/index.ts';

type Axis = readonly [number, number, number];
const dot = (a: Axis, b: Axis): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Axis, b: Axis): Axis => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Axis): Axis => {
  const length = Math.sqrt(dot(a, a)) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

function widestAxis(places: readonly Place[], without?: Axis): Axis {
  let axis: Axis = unit([0.9, 0.31, 0.17]);
  for (let turn = 0; turn < 40; turn++) {
    let next: [number, number, number] = [axis[0] * 1e-3, axis[1] * 1e-3, axis[2] * 1e-3];
    for (const place of places) {
      const along = dot(place, axis);
      next = [next[0] + place[0] * along, next[1] + place[1] * along, next[2] + place[2] * along];
    }
    if (without) {
      const along = dot(next, without);
      next = [next[0] - without[0] * along, next[1] - without[1] * along, next[2] - without[2] * along];
    }
    axis = unit(next);
  }
  return axis;
}

const SCALE = 26;
const EDGE = 8;
const radiusOf = (symbol: string): number => 8 + elementOf(symbol).radii[0]! * 11;

export function drawMolecule({ atoms, bonds }: Molecule, places: readonly Place[], label: string): string {
  const across = widestAxis(places);
  const upright = widestAxis(places, across);
  const depth = cross(across, upright);
  const seen = places.map((place) => ({ x: dot(place, across) * SCALE, y: dot(place, upright) * SCALE, z: dot(place, depth) }));
  const reachX = Math.max(...seen.map(({ x }, atom) => Math.abs(x) + radiusOf(atoms[atom]!))) + EDGE;
  const reachY = Math.max(...seen.map(({ y }, atom) => Math.abs(y) + radiusOf(atoms[atom]!))) + EDGE;
  const rods = bonds.flatMap(([from, to, pairs]) => {
    const [a, b] = [seen[from]!, seen[to]!];
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const side = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
    return Array.from({ length: Math.min(3, pairs) }, (_, index) => {
      const shift = (index - (Math.min(3, pairs) - 1) / 2) * 6;
      return { z: Math.min(a.z, b.z) - 0.01, mark: `<line x1="${(a.x + side.x * shift).toFixed(1)}" y1="${(a.y + side.y * shift).toFixed(1)}" x2="${(b.x + side.x * shift).toFixed(1)}" y2="${(b.y + side.y * shift).toFixed(1)}" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>` };
    });
  });
  const balls = seen.map(({ x, y, z }, atom) => {
    const symbol = atoms[atom]!;
    const radius = radiusOf(symbol);
    const [across, down] = [x.toFixed(1), y.toFixed(1)];
    return { z, mark: `<circle cx="${across}" cy="${down}" r="${radius.toFixed(1)}" fill="#12142b" stroke="currentColor" stroke-width="1.4"/><text x="${across}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">${symbol}</text>` };
  });
  const marks = [...rods, ...balls].sort((a, b) => a.z - b.z).map(({ mark }) => mark).join('');
  return `<svg role="img" aria-label="${label}" viewBox="${-reachX} ${-reachY} ${2 * reachX} ${2 * reachY}" style="--w:${Math.round(2 * reachX)}">${marks}</svg>`;
}
