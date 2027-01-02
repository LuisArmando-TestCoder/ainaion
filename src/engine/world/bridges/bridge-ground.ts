/** @central The bridges as the feet, the head and the camera meet them. It works as Minecraft does: the parts of a bridge are sorted once into square cells, and whoever moves asks only the one cell it is over, so a fortress with thousands of stones costs no more than a garden wall. Every answer depends on how high the one who asks stands: stone below the knees is floor, stone before the body is a wall, and stone over the head is a roof one walks under. The iron of a gate joins the stones at the height it hangs at. `clearOf` tells how many metres around a spot are free of all of it. Nothing is ever switched off, for a falling body meets the same stones as a walking one. */
import { once } from '../../math/made-once.ts';
import { keptByPlace } from '../../math/kept-by-place.ts';
import { isWithin, type LayeredBody, TOUCHED_BODY } from '../../mappings/collision/index.ts';
import { STONE_SHAPES, type StoneShape } from '../../mappings/geometry/index.ts';
import { add, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Gates, gateSpan, hangGates } from './bridge-gates.ts';
import { type Bridge, deckTopAt } from './bridge-levels.ts';
import { type Part, reachOf, type Span, spansOf, type Stone } from './bridge-parts.ts';
import { gatesIn, isMasonry, masonryPlan } from './masonry-plan.ts';

export const NO_BRIDGES: BridgeGround = { topUnder: () => -Infinity, roofOver: () => Infinity, holds: () => false, touches: () => false, freeAt: () => Infinity, isHollow: () => false, clearOf: () => Infinity, floorMoves: () => undefined, gates: hangGates([]) };

export const BRIDGE_GROUND = { cell: 2, far: 60, joins: 0.02 } as const;

export interface PartColumns {
  readonly spansAt: (x: number, z: number) => readonly Span[];
  readonly mostInCell: number;
}

export interface BridgeGround {
  readonly topUnder: (direction: Vec3, standing: number, reach: number) => number;
  readonly roofOver: (at: Vec3, over: number) => number;
  readonly holds: (point: Vec3) => boolean;
  readonly touches: (point: Vec3) => boolean;
  readonly freeAt: (point: Vec3, within: number) => number;
  readonly isHollow: (point: Vec3) => boolean;
  readonly clearOf: (point: Vec3) => number;
  readonly floorMoves: (standing: Vec3) => Vec3 | undefined;
  readonly gates: Gates;
}

export function joined(spans: readonly Span[]): readonly Span[] {
  return spans.toSorted((one, other) => one.low - other.low).reduce<Span[]>((merged, span) => {
    const last = merged.at(-1);
    if (last && span.low <= last.top + BRIDGE_GROUND.joins) merged[merged.length - 1] = { low: last.low, top: Math.max(last.top, span.top) };
    else merged.push(span);
    return merged;
  }, []);
}

const LAID: Readonly<Partial<Record<Stone, StoneShape>>> = STONE_SHAPES;

function shodSpans(part: Part, x: number, z: number): readonly Span[] {
  const stands = LAID[part.stone]?.deep ?? 0;
  return spansOf(part, x, z).map(({ low, top }) => ({ low, top: top + stands }));
}

interface Standing {
  readonly part: Part;
  readonly reach: ReturnType<typeof reachOf>;
}

export function columnsOf(parts: readonly Part[], cell: number = BRIDGE_GROUND.cell): PartColumns {
  const cells = new Map<number, Standing[]>();
  const keyOf = (column: number, row: number): number => (column + 4096) * 8192 + row + 4096;
  parts.filter(({ isSoft }) => !isSoft).forEach((part) => {
    const reach = reachOf(part);
    const [x0, x1, z0, z1] = reach.map((metres) => Math.floor(metres / cell)) as unknown as Standing['reach'];
    for (let column = x0; column <= x1; column++) for (let row = z0; row <= z1; row++) {
      const key = keyOf(column, row);
      const held = cells.get(key);
      if (held) held.push({ part, reach });
      else cells.set(key, [{ part, reach }]);
    }
  });
  return {
    spansAt: keptByPlace((x, z) => joined((cells.get(keyOf(Math.floor(x / cell), Math.floor(z / cell))) ?? []).flatMap(({ part, reach: [x0, x1, z0, z1] }) => (x < x0 || x > x1 || z < z0 || z > z1 ? [] : shodSpans(part, x, z))))),
    mostInCell: Math.max(0, ...[...cells.values()].map(({ length: count }) => count)),
  };
}

export interface BuiltFrame {
  readonly foot: Vec3;
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly aside: Vec3;
}

export const worldOfFrame = ({ foot, ahead, up, aside }: BuiltFrame, [x, y, z]: Vec3): Vec3 => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));

export interface Framed {
  readonly frame: BuiltFrame;
  readonly reach: number;
  readonly spansAt: PartColumns['spansAt'];
  readonly isHollow?: ((spot: Vec3) => boolean) | undefined;
  readonly body?: LayeredBody;
}

export type FramedGround = Omit<BridgeGround, 'gates'>;

export const localIn = ({ foot, ahead, up, aside }: BuiltFrame, point: Vec3): Vec3 => {
  const away = sub(point, foot);
  return [dot(away, ahead), dot(away, up), dot(away, aside)];
};

export function groundOfFrames(built: readonly Framed[]): FramedGround {
  const nearTo = (point: Vec3): Framed | undefined => {
    let [nearest, least]: [Framed | undefined, number] = [undefined, 1];
    for (const each of built) {
      const { frame: { foot }, reach } = each;
      const [x, y, z] = [point[0] - foot[0], point[1] - foot[1], point[2] - foot[2]];
      const share = (x * x + y * y + z * z) / (reach * reach);
      if (share < least) [nearest, least] = [each, share];
    }
    return nearest;
  };
  const holds = (point: Vec3): boolean => {
    const near = nearTo(point);
    if (!near) return false;
    const [x, y, z] = localIn(near.frame, point);
    return near.spansAt(x, z).some(({ low, top }) => y > low && y < top);
  };
  return {
    topUnder: (direction, standing, reach) => {
      const way = normalize(direction);
      const near = nearTo(scale(way, standing));
      if (!near) return Number.NEGATIVE_INFINITY;
      const { frame } = near;
      const [x, y, z] = localIn(frame, scale(way, standing));
      const met = near.spansAt(x, z).findLast(({ low }) => low < y + reach);
      return met ? (met.top + length(frame.foot)) / dot(way, frame.up) : Number.NEGATIVE_INFINITY;
    },
    roofOver: (at, over) => {
      const near = nearTo(at);
      if (!near) return Infinity;
      const [x, y, z] = localIn(near.frame, at);
      const roof = near.spansAt(x, z).find(({ low }) => low > y + over);
      return roof ? length(add(at, scale(near.frame.up, roof.low - y))) : Infinity;
    },
    holds,
    touches: (point) => {
      const near = nearTo(point);
      return near?.body ? isWithin(near.body, localIn(near.frame, point)) : holds(point);
    },
    freeAt: (point, within) => {
      const near = nearTo(point);
      return near?.body?.outside(localIn(near.frame, point), within) ?? Infinity;
    },
    isHollow: (point) => {
      const near = nearTo(point);
      return near?.isHollow?.(localIn(near.frame, point)) ?? false;
    },
    clearOf: (point) => built.reduce((least, { frame, reach }) => Math.min(least, Math.max(0, length(sub(point, frame.foot)) - reach)), Infinity),
    floorMoves: () => undefined,
  };
}

export const framedGround = (works: readonly (BuiltFrame & { readonly parts: readonly Part[]; readonly reach: number; readonly isHollow?: Framed['isHollow']; readonly body?: LayeredBody })[]): FramedGround => groundOfFrames(works.map((work): Framed => {
  const columns = once(() => columnsOf(work.parts));
  return { frame: work, reach: work.reach + BRIDGE_GROUND.far, spansAt: (x, z) => columns().spansAt(x, z), isHollow: work.isHollow, ...(work.body && { body: work.body }) };
}));

export const besideOther = ({ gates, topUnder, roofOver, holds, touches, freeAt, isHollow, clearOf, floorMoves }: BridgeGround, other: FramedGround): BridgeGround => ({
  gates,
  topUnder: (direction, standing, reach) => Math.max(topUnder(direction, standing, reach), other.topUnder(direction, standing, reach)),
  roofOver: (at, over) => Math.min(roofOver(at, over), other.roofOver(at, over)),
  holds: (point) => holds(point) || other.holds(point),
  touches: (point) => touches(point) || other.touches(point),
  freeAt: (point, within) => Math.min(freeAt(point, within), other.freeAt(point, within)),
  isHollow: (point) => isHollow(point) || other.isHollow(point),
  clearOf: (point) => Math.min(clearOf(point), other.clearOf(point)),
  floorMoves: (standing) => floorMoves(standing) ?? other.floorMoves(standing),
});

export const withStones = (ground: BridgeGround, stones: Pick<LayeredBody, 'outside'>): BridgeGround => ({
  ...ground,
  touches: (point) => ground.touches(point) || stones.outside(point, TOUCHED_BODY.asksOnlySide) < 0,
  freeAt: (point, within) => Math.min(ground.freeAt(point, within), stones.outside(point, within)),
});

export function bridgeGround(bridges: readonly Bridge[]): BridgeGround {
  const hung = bridges.flatMap((bridge) => gatesIn(bridge).map((gate) => ({ bridge, gate })));
  const gates = hangGates(hung);
  const stone = groundOfFrames(bridges.filter(isMasonry).map((bridge): Framed => {
    const columns = once(() => columnsOf(masonryPlan(bridge).parts));
    const hanging = hung.flatMap((each, place) => (each.bridge === bridge ? [{ gate: each.gate, place }] : []));
    return {
      frame: bridge,
      reach: bridge.long / 2 + 3 * BRIDGE_GROUND.far,
      spansAt: (x, z) => {
        const iron = hanging.flatMap(({ gate, place }) => gateSpan(gate, gates.lifts()[place]!, x, z) ?? []);
        const laid = columns().spansAt(x, z);
        return iron.length > 0 ? joined([...laid, ...iron]) : laid;
      },
    };
  }));
  const timber = bridges.filter((bridge) => !isMasonry(bridge));
  const woodenUnder = (direction: Vec3, standing: number, reach: number): number => timber.reduce((top, bridge) => {
    const deck = deckTopAt(bridge, normalize(direction));
    return deck < standing + reach ? Math.max(top, deck) : top;
  }, Number.NEGATIVE_INFINITY);
  return { ...stone, gates, topUnder: (direction, standing, reach) => Math.max(woodenUnder(direction, standing, reach), stone.topUnder(direction, standing, reach)) };
}
