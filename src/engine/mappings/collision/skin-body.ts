/** @central A body made of the closed skin that is drawn, whatever its form: the very triangles of the mesh. `skinsIn` finds the skins one mesh is laid of. `feltMesh` prepares some of them to be touched: the end of a limb, which the drawing hides inside another and leaves open or lays the wrong way round, gets a lid. Where the drawing knows what a corner is laid round, `heartOf`, an open skin is filled down to there instead, so that a patch over a joint is as solid as the limb it covers; hearts closer than `heartsApart` are one. A skin whose drawn `facing` looks inward is turned, and a tree of boxes is laid over all of them (box-tree.ts). That takes a while for a large mesh, and what comes out are plain lists, so a thread beside the picture can do it. `drawnAs` says which corner of the drawing a place is, for whoever wants to read more there than where it is. `meshBody` makes a body of it: a place is within when a straight way out of it leaves the skins oftener than it enters them. `skinOf` does all of it for one skin, when somebody first comes near. */
import { cross, distanceBetween, dot, sub, type Vec3 } from '../../math/vec3.ts';
import { bounded, type LayeredBody, TOUCHED_BODY } from './body.ts';
import { type BoxTree, nearestIn, sortedTree, type Tally, woundAlong } from './box-tree.ts';

export const SKIN_BODY = { tilts: [0.0371, 0.0193], heartsApart: 0.12 } as const;

export interface DrawnMesh {
  readonly metres: Float32Array;
  readonly floats: number;
  readonly triangles: Uint32Array;
  readonly facing: (corner: number) => Vec3;
  readonly heartOf?: (corner: number) => Vec3;
  readonly heartsApart?: number;
}

export interface SkinSpan {
  readonly from: number;
  readonly to: number;
}

const CORNER = 3;
const NAMES = 2 ** 26;
const AXES = [0, 1, 2] as const;

export function skinsIn({ triangles }: DrawnMesh, isWanted: (corner: number) => boolean): readonly SkinSpan[] {
  const skins: { from: number; to: number }[] = [];
  let last = -1;
  for (let at = 0; at < triangles.length; at += CORNER) {
    const [one, other, third] = [triangles[at]!, triangles[at + 1]!, triangles[at + 2]!];
    const isNew = Math.min(one, other, third) > last;
    last = Math.max(last, one, other, third);
    if (!isWanted(one)) continue;
    if (isNew || skins.length === 0) skins.push({ from: at, to: at + CORNER });
    else skins.at(-1)!.to = at + CORNER;
  }
  return skins;
}

export interface FeltMesh extends BoxTree {
  readonly drawnAs: Uint32Array;
}

export const buffersOf = ({ places, triangles, boxes, drawnAs }: FeltMesh): readonly ArrayBuffer[] => [places, triangles, boxes, drawnAs].map(({ buffer }) => buffer as ArrayBuffer);

interface Places {
  readonly metres: number[];
  readonly drawnAs: number[];
  readonly named: (corner: number, x: number, y: number, z: number) => number;
}

const SPREADS = [7919.13, 104_729.7, 1_299_709.3] as const;

function createPlaces(): Places {
  const metres: number[] = [];
  const drawnAs: number[] = [];
  const names = new Map<number, number>();
  const isAt = (name: number, x: number, y: number, z: number): boolean => metres[name * CORNER] === x && metres[name * CORNER + 1] === y && metres[name * CORNER + 2] === z;
  return {
    metres,
    drawnAs,
    named: (corner, x, y, z) => {
      let key = x * SPREADS[0] + y * SPREADS[1] + z * SPREADS[2];
      for (let known = names.get(key); known !== undefined; known = names.get(++key)) if (isAt(known, x, y, z)) return known;
      names.set(key, drawnAs.length);
      metres.push(x, y, z);
      return drawnAs.push(corner) - 1;
    },
  };
}

function rimsOf(skin: readonly number[]): readonly (readonly [number, number])[] {
  const turns = new Map<number, { readonly side: readonly [number, number]; oftener: number }>();
  for (let at = 0; at < skin.length; at += CORNER) for (let side = 0; side < CORNER; side++) {
    const [from, to] = [skin[at + side]!, skin[at + ((side + 1) % CORNER)]!];
    if (from === to) continue;
    const [low, high] = [Math.min(from, to), Math.max(from, to)];
    const name = low * NAMES + high;
    const known = turns.get(name) ?? { side: [low, high], oftener: 0 };
    known.oftener += from < to ? 1 : -1;
    turns.set(name, known);
  }
  return [...turns.values()].flatMap(({ side: [low, high], oftener }) => Array.from({ length: Math.abs(oftener) }, () => (oftener > 0 ? [low, high] : [high, low]) as readonly [number, number]));
}

function lidsOn(skin: readonly number[], { metres, drawnAs }: Places): readonly number[] {
  const sides = rimsOf(skin);
  const ropes = new Map<number, number>();
  const endOf = (place: number): number => {
    let end = place;
    while (ropes.has(end)) end = ropes.get(end)!;
    return end;
  };
  for (const [from, to] of sides) if (endOf(from) !== endOf(to)) ropes.set(endOf(from), endOf(to));
  const rings = new Map<number, (readonly [number, number])[]>();
  for (const side of sides) rings.set(endOf(side[0]), [...(rings.get(endOf(side[0])) ?? []), side]);
  return [...rings.values()].flatMap((ring) => {
    const middle = drawnAs.push(drawnAs[ring[0]![0]]!) - 1;
    metres.push(...AXES.map((axis) => ring.reduce((sum, [from]) => sum + metres[from * CORNER + axis]!, 0) / ring.length));
    return ring.flatMap(([from, to]) => [to, from, middle]);
  });
}

function wedgesUnder(skin: readonly number[], { drawnAs, named }: Places, heartOf: (corner: number) => Vec3, heartsApart: number): readonly number[] {
  const rims = rimsOf(skin);
  if (rims.length === 0) return [];
  const hearts = new Map<number, number>();
  const laid: { readonly at: Vec3; readonly name: number }[] = [];
  const laidNear = (at: Vec3, corner: number): number => {
    const beside = heartsApart > 0 ? laid.find((heart) => distanceBetween(heart.at, at) < heartsApart) : undefined;
    if (beside) return beside.name;
    const name = named(corner, ...(at as [number, number, number]));
    laid.push({ at, name });
    return name;
  };
  const heartUnder = (place: number): number => {
    const known = hearts.get(place) ?? laidNear(heartOf(drawnAs[place]!), drawnAs[place]!);
    hearts.set(place, known);
    return known;
  };
  const wedges: number[] = [];
  const close = (one: number, other: number, third: number): void => {
    if (one !== other && other !== third && third !== one) wedges.push(one, other, third);
  };
  for (const [from, to] of rims) {
    close(to, from, heartUnder(from));
    close(to, heartUnder(from), heartUnder(to));
  }
  for (let at = 0; at < skin.length; at += CORNER) close(heartUnder(skin[at]!), heartUnder(skin[at + 2]!), heartUnder(skin[at + 1]!));
  return wedges;
}

function litFrom(skin: readonly number[], { metres, drawnAs }: Places, facing: DrawnMesh['facing']): number {
  const placeOf = (place: number): Vec3 => AXES.map((axis) => metres[place * CORNER + axis]!) as unknown as Vec3;
  let outward = 0;
  for (let at = 0; at < skin.length; at += CORNER) {
    const [one, other, third] = [placeOf(skin[at]!), placeOf(skin[at + 1]!), placeOf(skin[at + 2]!)];
    outward += dot(cross(sub(other, one), sub(third, one)), facing(drawnAs[skin[at]!]!));
  }
  return outward;
}

export function feltMesh({ metres, floats, triangles, facing, heartOf, heartsApart = SKIN_BODY.heartsApart }: DrawnMesh, spans: readonly SkinSpan[]): FeltMesh {
  const places = createPlaces();
  const felt: number[] = [];
  for (const { from, to } of spans) {
    const skin = Array.from(triangles.subarray(from, to), (corner) => places.named(corner, metres[corner * floats]!, metres[corner * floats + 1]!, metres[corner * floats + 2]!));
    const closed = [...skin, ...(heartOf ? wedgesUnder(skin, places, heartOf, heartsApart) : lidsOn(skin, places))];
    const isInsideOut = litFrom(skin, places, facing) < 0;
    for (let at = 0; at < closed.length; at += CORNER) felt.push(closed[at]!, closed[at + (isInsideOut ? 2 : 1)]!, closed[at + (isInsideOut ? 1 : 2)]!);
  }
  return { ...sortedTree(Float32Array.from(places.metres), Uint32Array.from(felt)), drawnAs: Uint32Array.from(places.drawnAs) };
}

export function ballOf({ boxes, triangles }: BoxTree): Pick<LayeredBody, 'middle' | 'reach'> {
  if (triangles.length === 0) return { middle: [0, 0, 0], reach: 0 };
  return {
    middle: AXES.map((axis) => (boxes[axis]! + boxes[axis + CORNER]!) / 2) as unknown as Vec3,
    reach: Math.hypot(...AXES.map((axis) => boxes[axis + CORNER]! - boxes[axis]!)) / 2,
  };
}

export function windsRound(tree: BoxTree, [x, y, z]: Vec3, tally: Tally): number {
  const out = Math.max(0, tree.boxes[CORNER]! - x) + 1;
  return woundAlong(tree, { from: [x + out, y + out * SKIN_BODY.tilts[0], z + out * SKIN_BODY.tilts[1]], to: [x, y, z] }, tally);
}

export function meshBody(tree: BoxTree, tally: Tally = { triangles: 0 }): LayeredBody {
  const { middle, reach } = ballOf(tree);
  return bounded(middle, reach, (at, within) => {
    const side = windsRound(tree, at, tally) > 0 ? -1 : 1;
    return side * (within <= TOUCHED_BODY.asksOnlySide ? within : nearestIn(tree, at, within, tally));
  });
}

export function skinOf(mesh: DrawnMesh, span: SkinSpan): LayeredBody {
  let felt: LayeredBody | undefined;
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let at = span.from; at < span.to; at++) for (const axis of AXES) {
    const metres = mesh.metres[mesh.triangles[at]! * mesh.floats + axis]!;
    low[axis] = Math.min(low[axis]!, metres);
    high[axis] = Math.max(high[axis]!, metres);
  }
  const middle = low.map((least, axis) => (least + high[axis]!) / 2) as unknown as Vec3;
  return bounded(middle, Math.hypot(...low.map((least, axis) => high[axis]! - least)) / 2, (at, within) => {
    felt ??= meshBody(feltMesh(mesh, [span]));
    return felt.outside(at, within);
  });
}
