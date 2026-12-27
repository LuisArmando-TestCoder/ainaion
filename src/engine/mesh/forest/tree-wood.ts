/** @central The wood of a forest tree: limbs as tubes with a gnarled skin. `tubeOf` carries one frame along a limb without twisting it, `skinAt` is the one place that says where the skin of a tube lies, so bark, moss, creepers and ferns all sit on the same surface. */
import type { Vec3 } from '../../math/vec3.ts';
import { neededPoints, roundedLine, softenedLine } from '../curve.ts';
import { FULL_TURN } from '../../world/turns.ts';
import { crossOf, unitOf } from '../sanctuary/brush.ts';
import type { Node } from '../sanctuary/growth-rules.ts';
import { mixed, plus } from '../sanctuary/polar.ts';
import { paintOfBark, TREE_VERTEX, type TreeBrush, type TreePoint } from './tree-brush.ts';

export const TREE_GNARL = { folds: 3, foldDeep: 0.11, ridges: 7, ridgeDeep: 0.05, twistsPerMetre: 0.55, slopeProbe: 0.02, closesWiderThan: 0.03, tipLong: 1.2, softens: 2, rounds: 3 } as const;

interface TubeRing {
  readonly at: Vec3;
  readonly wide: number;
  readonly heading: Vec3;
  readonly across: Vec3;
  readonly over: Vec3;
  readonly metres: number;
}

export interface Tube {
  readonly rings: readonly TubeRing[];
  readonly gnarl: number;
  readonly turn: number;
}

export interface Skin {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly grain: Vec3;
  readonly heart: Vec3;
  readonly wide: number;
}

const between = (a: Vec3, b: Vec3): Vec3 => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
const sized = (v: Vec3): number => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);

export function tubeOf(grown: readonly Node[], gnarl: number, turn: number): Tube {
  const line = roundedLine({ points: softenedLine(grown.map(({ at }) => at), TREE_GNARL.softens), girths: grown.map(({ wide }) => wide) }, TREE_GNARL.rounds);
  const nodes = line.points.map((at, index) => ({ at, wide: line.girths[index]! }));
  const rings: TubeRing[] = [];
  let across: Vec3 = [1, 0, 0];
  let metres = 0;
  nodes.forEach(({ at, wide }, index) => {
    const before = nodes[Math.max(0, index - 1)]!.at;
    const after = nodes[Math.min(nodes.length - 1, index + 1)]!.at;
    const heading = unitOf(between(before, after));
    if (index === 0) across = Math.abs(heading[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0];
    const leaning = across[0] * heading[0] + across[1] * heading[1] + across[2] * heading[2];
    across = unitOf(plus(across, heading, -leaning));
    metres += index === 0 ? 0 : sized(between(before, at));
    rings.push({ at, wide, heading, across, over: crossOf(heading, across), metres });
  });
  return { rings, gnarl, turn };
}

function swelling({ gnarl, turn }: Tube, angle: number, metres: number): number {
  const wound = angle + turn + metres * TREE_GNARL.twistsPerMetre;
  return 1 + gnarl * (TREE_GNARL.foldDeep * Math.sin(TREE_GNARL.folds * wound) + TREE_GNARL.ridgeDeep * Math.sin(TREE_GNARL.ridges * wound - metres * 2.1));
}

export function skinAt(tube: Tube, share: number, angle: number): Skin {
  const place = Math.min(1, Math.max(0, share)) * (tube.rings.length - 1);
  const ring = Math.min(tube.rings.length - 2, Math.floor(place));
  const [low, high, part] = [tube.rings[ring]!, tube.rings[ring + 1]!, place - ring];
  const [heart, heading, across, over] = [mixed(low.at, high.at, part), unitOf(mixed(low.heading, high.heading, part)), unitOf(mixed(low.across, high.across, part)), unitOf(mixed(low.over, high.over, part))];
  const metres = low.metres + (high.metres - low.metres) * part;
  const wide = low.wide + (high.wide - low.wide) * part;
  const reachAt = (turned: number): number => wide * swelling(tube, turned, metres);
  const outward = (turned: number): Vec3 => plus([across[0] * Math.cos(turned), across[1] * Math.cos(turned), across[2] * Math.cos(turned)], over, Math.sin(turned));
  const steepness = (reachAt(angle + TREE_GNARL.slopeProbe) - reachAt(angle - TREE_GNARL.slopeProbe)) / (2 * TREE_GNARL.slopeProbe * Math.max(1e-4, reachAt(angle)));
  const narrows = (low.wide - high.wide) / Math.max(1e-3, high.metres - low.metres);
  const normal = unitOf(plus(plus(outward(angle), outward(angle + FULL_TURN / 4), -steepness), heading, narrows));
  return { at: plus(heart, outward(angle), reachAt(angle)), normal, grain: heading, heart, wide };
}

export function layTube(brush: TreeBrush, tube: Tube, sides: number, mostTurn: number, own: number, mossy: number, openAt: (at: Vec3) => number): void {
  const last = tube.rings.length - 1;
  const coat = { matter: 'wood', paint: paintOfBark(0, 0), own, mossy, open: 1 } as const;
  const kept = neededPoints({ points: tube.rings.map(({ at }) => at), girths: tube.rings.map(({ wide }) => wide) }, mostTurn);
  kept.slice(1).forEach((to, step) => {
    const from = kept[step]!;
    const points = [from, to].flatMap((ring) =>
      Array.from({ length: sides }, (_, side): TreePoint => {
        const angle = (side / sides) * FULL_TURN;
        const { at, normal, heart, wide } = skinAt(tube, ring / last, angle);
        return { root: heart, offset: between(heart, at), normal, swing: tube.rings[ring]!.metres / TREE_VERTEX.barkSpan, along: ring / last, paint: paintOfBark(angle, wide), open: openAt(at) };
      }));
    const corners = Array.from({ length: sides }, (_, side) => {
      const next = (side + 1) % sides;
      return [side, next, sides + next, side, sides + next, sides + side];
    }).flat();
    brush.piece(points, corners, coat);
  });
  const { at: end, heading, wide, metres } = tube.rings[last]!;
  if (wide < TREE_GNARL.closesWiderThan) return;
  const tip: TreePoint = { root: end, offset: plus([0, 0, 0], heading, wide * TREE_GNARL.tipLong), normal: heading, swing: metres / TREE_VERTEX.barkSpan, along: 1, paint: paintOfBark(0, 0) };
  const rim = Array.from({ length: sides }, (_, side): TreePoint => {
    const angle = (side / sides) * FULL_TURN;
    const { at, normal, heart } = skinAt(tube, 1, angle);
    return { ...tip, root: heart, offset: between(heart, at), normal, paint: paintOfBark(angle, wide) };
  });
  brush.piece([...rim, tip], rim.flatMap((_, side) => [side, (side + 1) % sides, sides]), { ...coat, open: openAt(end) });
}
