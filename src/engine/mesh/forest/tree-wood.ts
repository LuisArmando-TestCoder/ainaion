/** @central The wood of a forest tree: limbs that wear the forms of layered geometry. `skinAt` is the one place that says where its skin lies, so bark, moss, creepers and ferns all sit on the same surface, and `layTube` lays it for one band of distance. */
import type { Vec3 } from '../../math/vec3.ts';
import { PLACELESS, type Place } from '../../mappings/places/index.ts';
import { formIn, type JointPatch, type LayeredForm, layLimb, type LimbAsked, type LimbFamily, limbLine, packedSink, type RingedLine, type SeenBetween, skinOn, trianglesOfLimb, WOOD_FORMS, type WoodForm } from '../../mappings/geometry/index.ts';
import type { GivesAlong, GivingWood } from '../../mappings/swaying/index.ts';
import { neededPoints, roundedLine, softenedLine } from '../curve.ts';
import { WOOD_STANCE } from '../../world/wood-stance.ts';
import { crossOf, unitOf } from '../sanctuary/brush.ts';
import type { Node } from '../sanctuary/growth-rules.ts';
import { plus, UP } from '../sanctuary/polar.ts';
import type { Twig } from './tree-twigs.ts';
import { paintOfBark, TREE_VERTEX, type TreeBrush, type TreeCoat, type TreePoint } from './tree-brush.ts';

export const TREE_LIMB = { closesWiderThan: 0.03, tipLong: 1.2, crownLong: 0.25, softens: 2, rounds: 3 } as const;
export const TREE_TWIG = { sides: 3, bows: 0.12, bendsFrom: 12 } as const;

export interface Tube extends RingedLine {
  readonly made: WoodForm;
  readonly form: LayeredForm;
  readonly skin: ReturnType<typeof skinOn>;
  readonly gives: GivesAlong;
  readonly line: RingedLine;
}

export interface Skin {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly grain: Vec3;
}

export interface LaidFor {
  readonly seen: (at: Vec3) => SeenBetween;
  readonly mostTurn: number;
  readonly most: { readonly around: number; readonly along: number };
}

const between = (a: Vec3, b: Vec3): Vec3 => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
const sized = (v: Vec3): number => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);

export function tubeOf(wood: GivingWood, grown: readonly Node[], made: WoodForm, own: number, family: LimbFamily, place: Place = PLACELESS): Tube {
  const line = limbLine(roundedLine({ points: softenedLine(grown.map(({ at }) => at), TREE_LIMB.softens), girths: grown.map(({ wide }) => wide) }, TREE_LIMB.rounds), own);
  const form = formIn(WOOD_FORMS[made], place);
  family.add({ line, form });
  return { ...line, line, made, form, skin: skinOn(line, form, family), gives: wood.limb(line, WOOD_STANCE[made]) };
}

export function skinAt(tube: Tube, share: number, angle: number): Skin {
  return { ...tube.skin(share, angle), grain: tube.ringAt(share).heading };
}

export const askedOf = (tube: Tube, { seen, mostTurn, most }: LaidFor): LimbAsked => ({
  form: tube.form,
  seen,
  bends: neededPoints({ points: tube.rings.map(({ at }) => at), girths: tube.rings.map(({ girth }) => girth) }, mostTurn).map((ring) => ring / (tube.rings.length - 1)),
  most,
});

const ownOf = (index: number): number => (index * 0.618) % 1;

export interface WoodCoat {
  readonly mossy: number;
  readonly openAt: (at: Vec3) => number;
}

export function layJoints(brush: TreeBrush, tubes: readonly Tube[], joints: readonly JointPatch[], { mossy, openAt }: WoodCoat): void {
  for (const { line, corners, triangles } of joints) {
    const index = tubes.findIndex((tube) => tube.line === line);
    const { metres, gives } = tubes[index]!;
    const points = corners.map(({ at, heart, normal, sinks, angle, girth, along }): TreePoint => ({ root: heart, offset: between(heart, at), normal, sinks: packedSink(sinks), swing: along / TREE_VERTEX.barkSpan, along: along / metres, paint: paintOfBark(angle, girth), open: openAt(at), gives: gives(along / metres) }));
    brush.piece(points, triangles, { matter: 'wood', paint: paintOfBark(0, 0), own: ownOf(index), mossy, open: 1 });
  }
}

export function layTube(brush: TreeBrush, tubes: readonly Tube[], index: number, laidFor: LaidFor, { mossy, openAt }: WoodCoat): void {
  const tube = tubes[index]!;
  const laid = layLimb(tube, askedOf(tube, laidFor));
  const vectorAt = (from: Float32Array, corner: number): Vec3 => [from[corner * 3]!, from[corner * 3 + 1]!, from[corner * 3 + 2]!];
  const gives = laid.rings.map(({ along }) => tube.gives(along / tube.metres));
  const points = laid.rings.flatMap(({ at, girth, along, share }, row) => Array.from({ length: laid.around }, (_, side): TreePoint => {
    const corner = row * laid.around + side;
    const offset = vectorAt(laid.offsets, corner);
    return { root: at, offset, normal: vectorAt(laid.normals, corner), sinks: packedSink(laid.sinks[corner]!), swing: along / TREE_VERTEX.barkSpan, along: share, paint: paintOfBark((side / laid.around) * 2 * Math.PI, girth), open: openAt(plus(at, offset, 1)), gives: gives[row]! };
  }));
  const triangles = trianglesOfLimb(laid);
  const end = laid.rings[laid.rings.length - 1]!;
  const coat: TreeCoat = { matter: 'wood', paint: paintOfBark(0, 0), own: ownOf(index), mossy, open: openAt(end.at) };
  if (end.girth < TREE_LIMB.closesWiderThan) return brush.piece(points, triangles, coat);
  const long = tube.made === 'trunk' ? TREE_LIMB.crownLong : TREE_LIMB.tipLong;
  const peak: TreePoint = { root: end.at, offset: plus([0, 0, 0], end.heading, end.girth * long), normal: end.heading, swing: end.along / TREE_VERTEX.barkSpan, along: end.share, paint: paintOfBark(0, 0), gives: gives[gives.length - 1]! };
  const rim = points.length - laid.around;
  const lid = Array.from({ length: laid.around }, (_, side) => [rim + side, rim + ((side + 1) % laid.around), points.length]).flat();
  brush.piece([...points, peak], [...triangles, ...lid], coat);
}

export function layTwig(brush: TreeBrush, { from, to, girths: [thick, thin] }: Twig, own: number, open: number, pixel: number, givesAt: GivingWood['near']): void {
  const [foot, tip] = [givesAt(from), givesAt(to)];
  const { sides, bows } = TREE_TWIG;
  const way = between(from, to);
  const long = sized(way);
  const pieces = bows * long > pixel * TREE_TWIG.bendsFrom ? 2 : 1;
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
      return { root, offset: [normal[0] * wide, normal[1] * wide, normal[2] * wide], normal, swing: (share * long) / TREE_VERTEX.barkSpan, along: share, paint: paintOfBark(angle, wide), gives: foot + (tip - foot) * share };
    });
  }).flat();
  brush.piece(points, trianglesOfLimb({ rings: { length: pieces + 1 }, around: sides }), { matter: 'wood', paint: paintOfBark(0, 0), own, open });
}
