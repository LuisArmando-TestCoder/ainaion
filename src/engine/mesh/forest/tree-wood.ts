/** @central The wood of a forest tree: limbs that wear the forms of layered geometry. `skinAt` is the one place that says where its skin lies, so bark, moss, creepers and ferns all sit on the same surface, and `layTube` lays it for one band of distance. */
import type { Vec3 } from '../../math/vec3.ts';
import { type LaidRing, layLimb, limbLine, packedSink, type RingedLine, type SeenBetween, skinOn, trianglesOfLimb, WOOD_FORMS, type WoodForm } from '../../mappings/geometry/index.ts';
import { neededPoints, roundedLine, softenedLine } from '../curve.ts';
import { crossOf, unitOf } from '../sanctuary/brush.ts';
import type { Node } from '../sanctuary/growth-rules.ts';
import { plus, UP } from '../sanctuary/polar.ts';
import type { Twig } from './tree-twigs.ts';
import { paintOfBark, TREE_VERTEX, type TreeBrush, type TreePoint } from './tree-brush.ts';

export const TREE_LIMB = { closesWiderThan: 0.03, tipLong: 1.2, shoulderLong: 0.5, softens: 2, rounds: 3 } as const;
export const TREE_TWIG = { sides: 3, pieces: 2, bows: 0.12 } as const;

export interface Tube extends RingedLine {
  readonly form: WoodForm;
  readonly skin: ReturnType<typeof skinOn>;
}

export interface Skin {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly grain: Vec3;
}

export interface LaidFor {
  readonly seen: SeenBetween;
  readonly mostTurn: number;
  readonly most: { readonly around: number; readonly along: number };
}

const between = (a: Vec3, b: Vec3): Vec3 => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
const sized = (v: Vec3): number => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);

export function tubeOf(grown: readonly Node[], form: WoodForm, own: number): Tube {
  const line = limbLine(roundedLine({ points: softenedLine(grown.map(({ at }) => at), TREE_LIMB.softens), girths: grown.map(({ wide }) => wide) }, TREE_LIMB.rounds), own);
  return { ...line, form, skin: skinOn(line, WOOD_FORMS[form]) };
}

export function skinAt(tube: Tube, share: number, angle: number): Skin {
  return { ...tube.skin(share, angle), grain: tube.ringAt(share).heading };
}

export function layTube(brush: TreeBrush, tube: Tube, { seen, mostTurn, most }: LaidFor, own: number, mossy: number, openAt: (at: Vec3) => number): void {
  const last = tube.rings.length - 1;
  const bends = neededPoints({ points: tube.rings.map(({ at }) => at), girths: tube.rings.map(({ girth }) => girth) }, mostTurn).map((ring) => ring / last);
  const laid = layLimb(tube, { form: WOOD_FORMS[tube.form], seen, bends, most });
  const vectorAt = (from: Float32Array, corner: number): Vec3 => [from[corner * 3]!, from[corner * 3 + 1]!, from[corner * 3 + 2]!];
  const points = laid.rings.flatMap(({ at, girth, along, share }, row) => Array.from({ length: laid.around }, (_, side): TreePoint => {
    const corner = row * laid.around + side;
    const offset = vectorAt(laid.offsets, corner);
    return { root: at, offset, normal: vectorAt(laid.normals, corner), sinks: packedSink(laid.sinks[corner]!), swing: along / TREE_VERTEX.barkSpan, along: share, paint: paintOfBark((side / laid.around) * 2 * Math.PI, girth), open: openAt(plus(at, offset, 1)) };
  }));
  const [first, end] = [laid.rings[0]!, laid.rings[laid.rings.length - 1]!];
  const endOver = ({ at, heading, girth, along, share }: LaidRing, long: number): TreePoint => {
    const normal: Vec3 = plus([0, 0, 0], heading, Math.sign(long));
    return { root: at, offset: plus([0, 0, 0], heading, girth * long), normal, swing: along / TREE_VERTEX.barkSpan, along: share, paint: paintOfBark(0, 0) };
  };
  const lidOver = (rim: number, peak: number): readonly number[] => Array.from({ length: laid.around }, (_, side) => [rim + side, rim + ((side + 1) % laid.around), peak]).flat();
  const triangles = trianglesOfLimb(laid);
  const ends = [
    ...(end.girth >= TREE_LIMB.closesWiderThan ? [{ rim: points.length - laid.around, peak: endOver(end, TREE_LIMB.tipLong) }] : []),
    ...(tube.form === 'root' ? [{ rim: 0, peak: endOver(first, -TREE_LIMB.shoulderLong) }] : []),
  ];
  brush.piece([...points, ...ends.map(({ peak }) => peak)], [...triangles, ...ends.flatMap(({ rim }, index) => lidOver(rim, points.length + index))], { matter: 'wood', paint: paintOfBark(0, 0), own, mossy, open: openAt(end.at) });
}

export function layTwig(brush: TreeBrush, { from, to, girths: [thick, thin] }: Twig, own: number, open: number): void {
  const { sides, pieces, bows } = TREE_TWIG;
  const way = between(from, to);
  const long = sized(way);
  const heading = unitOf(way);
  const across = unitOf(crossOf(heading, Math.abs(heading[1]) > 0.92 ? [1, 0, 0] : UP));
  const over = crossOf(heading, across);
  const points = Array.from({ length: pieces + 1 }, (_, piece) => {
    const share = piece / pieces;
    const wide = thick + (thin - thick) * share;
    const root = plus(plus(from, way, share), UP, -bows * long * Math.sin(Math.PI * share) * (0.5 + own));
    return Array.from({ length: sides }, (__, side): TreePoint => {
      const angle = (side / sides) * 2 * Math.PI;
      const normal = plus([across[0] * Math.cos(angle), across[1] * Math.cos(angle), across[2] * Math.cos(angle)], over, Math.sin(angle));
      return { root, offset: [normal[0] * wide, normal[1] * wide, normal[2] * wide], normal, swing: (share * long) / TREE_VERTEX.barkSpan, along: share, paint: paintOfBark(angle, wide) };
    });
  }).flat();
  brush.piece(points, trianglesOfLimb({ rings: { length: pieces + 1 }, around: sides }), { matter: 'wood', paint: paintOfBark(0, 0), own, open });
}
