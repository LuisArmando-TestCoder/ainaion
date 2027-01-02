/** @central Closes a solid that was built to be looked at, so that it can be felt. A carver leaves out what nobody sees: the underside of a step, the end of a beam. Every edge that only one triangle has is an edge of such a hole, and each hole is closed by a fan round its own middle. */
import { cross, length, sub, type Vec3 } from '../../math/vec3.ts';
import type { RootSolid } from './root-mesh.ts';

export const SEALED = { welded: 4096, leastFace: 1e-9 } as const;

type Cut = Pick<RootSolid, 'corners' | 'triangles'>;
type Edge = readonly [from: number, to: number];

interface Welded {
  readonly places: readonly Vec3[];
  readonly names: readonly number[];
}

function welded({ corners, triangles }: Cut): Welded {
  const known = new Map<string, number>();
  const places: Vec3[] = [];
  const nameOf = (corner: number): number => {
    const at: Vec3 = [corners[corner * 3]!, corners[corner * 3 + 1]!, corners[corner * 3 + 2]!];
    const key = at.map((metres) => Math.round(metres * SEALED.welded)).join();
    const found = known.get(key);
    if (found !== undefined) return found;
    known.set(key, places.length);
    return places.push(at) - 1;
  };
  const named = Array.from({ length: corners.length / 3 }, (_, corner) => nameOf(corner));
  return { places, names: Array.from(triangles, (corner) => named[corner]!) };
}

function openEdges(names: readonly number[], count: number): readonly Edge[] {
  const turns = new Map<number, number>();
  for (let at = 0; at < names.length; at += 3) for (let side = 0; side < 3; side++) {
    const [from, to] = [names[at + side]!, names[at + ((side + 1) % 3)]!];
    if (from === to) continue;
    const [edge, turn] = from < to ? [from * count + to, 1] : [to * count + from, -1];
    turns.set(edge, (turns.get(edge) ?? 0) + turn);
  }
  return [...turns].flatMap(([edge, turn]) => {
    const [low, high] = [Math.floor(edge / count), edge % count];
    return Array.from({ length: Math.abs(turn) }, (): Edge => (turn > 0 ? [low, high] : [high, low]));
  });
}

function holesAmong(edges: readonly Edge[]): readonly (readonly Edge[])[] {
  const beside = new Map<number, number>();
  const holeOf = (corner: number): number => {
    let hole = corner;
    while (beside.has(hole) && beside.get(hole) !== hole) hole = beside.get(hole)!;
    beside.set(corner, hole);
    return hole;
  };
  edges.forEach(([from, to]) => beside.set(holeOf(from), holeOf(to)));
  const holes = new Map<number, Edge[]>();
  for (const edge of edges) {
    const hole = holeOf(edge[0]);
    const known = holes.get(hole);
    if (known) known.push(edge);
    else holes.set(hole, [edge]);
  }
  return [...holes.values()];
}

const middleOf = (places: readonly Vec3[]): Vec3 => [0, 1, 2].map((axis) => places.reduce((sum, at) => sum + at[axis]!, 0) / places.length) as unknown as Vec3;

export function sealed(solid: Cut): Cut {
  const { places, names } = welded(solid);
  const closed = [...places];
  const faces = [...names];
  for (const hole of holesAmong(openEdges(names, places.length))) {
    const middle = closed.push(middleOf(hole.map(([from]) => places[from]!))) - 1;
    hole.forEach(([from, to]) => faces.push(to, from, middle));
  }
  const isFace = (at: number): boolean => {
    const [a, b, c] = [closed[faces[at]!]!, closed[faces[at + 1]!]!, closed[faces[at + 2]!]!];
    return length(cross(sub(b, a), sub(c, a))) > SEALED.leastFace;
  };
  const kept = Array.from({ length: faces.length / 3 }, (_, face) => face * 3).filter(isFace);
  return { corners: Float32Array.from(closed.flat()), triangles: Uint32Array.from(kept.flatMap((at) => faces.slice(at, at + 3))) };
}
