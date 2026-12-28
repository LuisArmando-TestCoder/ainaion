/** @central The bridges as the feet, the head and the camera meet them. It works as Minecraft does: the parts of a bridge are sorted once into square cells, and whoever moves asks only the one cell it is over, so a fortress with thousands of stones costs no more than a garden wall. Every answer depends on how high the one who asks stands: stone below the knees is floor, stone before the body is a wall, and stone over the head is a roof one walks under. The iron of a gate joins the stones at the height it hangs at. Nothing is ever switched off, for a falling body meets the same stones as a walking one. */
import { add, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Gate, type Gates, gateSpan, hangGates } from './bridge-gates.ts';
import { type Bridge, deckTopAt } from './bridge-levels.ts';
import { type Part, reachOf, type Span, spansOf } from './bridge-parts.ts';
import { gatesIn, isMasonry, masonryPlan } from './masonry-plan.ts';

export const NO_BRIDGES: BridgeGround = { topUnder: () => -Infinity, roofOver: () => Infinity, holds: () => false, gates: hangGates([]) };

export const BRIDGE_GROUND = { cell: 2, far: 60, joins: 0.02 } as const;

export interface PartColumns {
  readonly spansAt: (x: number, z: number) => readonly Span[];
  readonly mostInCell: number;
}

export interface BridgeGround {
  readonly topUnder: (direction: Vec3, standing: number, reach: number) => number;
  readonly roofOver: (at: Vec3, over: number) => number;
  readonly holds: (point: Vec3) => boolean;
  readonly gates: Gates;
}

function joined(spans: readonly Span[]): readonly Span[] {
  return spans.toSorted((one, other) => one.low - other.low).reduce<Span[]>((merged, span) => {
    const last = merged.at(-1);
    if (last && span.low <= last.top + BRIDGE_GROUND.joins) merged[merged.length - 1] = { low: last.low, top: Math.max(last.top, span.top) };
    else merged.push(span);
    return merged;
  }, []);
}

export function columnsOf(parts: readonly Part[]): PartColumns {
  const { cell } = BRIDGE_GROUND;
  const cells = new Map<number, Part[]>();
  const keyOf = (column: number, row: number): number => (column + 4096) * 8192 + row + 4096;
  parts.filter(({ isSoft }) => !isSoft).forEach((part) => {
    const [x0, x1, z0, z1] = reachOf(part).map((metres) => Math.floor(metres / cell)) as unknown as readonly [number, number, number, number];
    for (let column = x0; column <= x1; column++) for (let row = z0; row <= z1; row++) {
      const key = keyOf(column, row);
      const held = cells.get(key);
      if (held) held.push(part);
      else cells.set(key, [part]);
    }
  });
  let asked: { readonly x: number; readonly z: number; readonly found: readonly Span[] } = { x: NaN, z: NaN, found: [] };
  return {
    spansAt: (x, z) => {
      if (asked.x === x && asked.z === z) return asked.found;
      const near = cells.get(keyOf(Math.floor(x / cell), Math.floor(z / cell))) ?? [];
      asked = { x, z, found: joined(near.flatMap((part) => spansOf(part, x, z))) };
      return asked.found;
    },
    mostInCell: Math.max(0, ...[...cells.values()].map(({ length: count }) => count)),
  };
}

interface Standing {
  readonly bridge: Bridge;
  readonly reach: number;
  readonly columns: () => PartColumns;
  readonly gates: readonly { readonly gate: Gate; readonly place: number }[];
}

function once<Made>(make: () => Made): () => Made {
  let made: Made | undefined;
  return () => (made ??= make());
}

export function bridgeGround(bridges: readonly Bridge[]): BridgeGround {
  const hung = bridges.flatMap((bridge) => gatesIn(bridge).map((gate) => ({ bridge, gate })));
  const gates = hangGates(hung);
  const built = bridges.filter(isMasonry).map((bridge): Standing => ({
    bridge,
    reach: bridge.long / 2 + BRIDGE_GROUND.far,
    columns: once(() => columnsOf(masonryPlan(bridge).parts)),
    gates: hung.flatMap((each, place) => (each.bridge === bridge ? [{ gate: each.gate, place }] : [])),
  }));
  const spansAt = (standing: Standing, x: number, z: number): readonly Span[] => {
    const iron = standing.gates.flatMap(({ gate, place }) => gateSpan(gate, gates.lifts()[place]!, x, z) ?? []);
    const stone = standing.columns().spansAt(x, z);
    return iron.length > 0 ? joined([...stone, ...iron]) : stone;
  };
  const timber = bridges.filter((bridge) => !isMasonry(bridge));
  const nearTo = (point: Vec3): Standing | undefined => built.find(({ bridge: { foot }, reach }) => {
    const [x, y, z] = [point[0] - foot[0], point[1] - foot[1], point[2] - foot[2]];
    return x * x + y * y + z * z < (reach + 2 * BRIDGE_GROUND.far) ** 2;
  });
  const localOf = ({ foot, ahead, up, aside }: Bridge, point: Vec3): Vec3 => {
    const away = sub(point, foot);
    return [dot(away, ahead), dot(away, up), dot(away, aside)];
  };
  return {
    gates,
    topUnder: (direction, standing, reach) => {
      const way = normalize(direction);
      const wooden = timber.reduce((top, bridge) => {
        const deck = deckTopAt(bridge, way);
        return deck < standing + reach ? Math.max(top, deck) : top;
      }, Number.NEGATIVE_INFINITY);
      const near = nearTo(scale(way, standing));
      if (!near) return wooden;
      const { bridge } = near;
      const [x, y, z] = localOf(bridge, scale(way, standing));
      const met = spansAt(near, x, z).findLast(({ low }) => low < y + reach);
      return met ? Math.max(wooden, (met.top + length(bridge.foot)) / dot(way, bridge.up)) : wooden;
    },
    roofOver: (at, over) => {
      const near = nearTo(at);
      if (!near) return Infinity;
      const [x, y, z] = localOf(near.bridge, at);
      const roof = spansAt(near, x, z).find(({ low }) => low > y + over);
      return roof ? length(add(at, scale(near.bridge.up, roof.low - y))) : Infinity;
    },
    holds: (point) => {
      const near = nearTo(point);
      if (!near) return false;
      const [x, y, z] = localOf(near.bridge, point);
      return spansAt(near, x, z).some(({ low, top }) => y > low && y < top);
    },
  };
}
