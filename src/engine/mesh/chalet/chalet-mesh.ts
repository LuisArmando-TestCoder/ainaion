/** @central The mesh of a chalet: every solid of every piece laid (chalet-shapes.ts) into the mesh of the distance from which its size can still be told (`CHALET_MESH.seen`), so what is too small to be seen is never drawn. The whole house is laid once for every distance in `laidFrom`, for an eye among its things and for one that stands off, and a farther one is nothing but the same shapes asked for by a wider pixel; each is drawn until the next begins. What throws shade is laid once more for the texel of the shade picture. The corner of a solid carries its finish with the dice of its solid. A corner of a thing that can be taken up also carries the number of that thing, over its finish, so that all of them are one mesh and each still moves by itself. They are a level of their own, since they may be carried to wherever the house reaches. */
import { pixelFrom } from '../../mappings/geometry/index.ts';
import { cross, normalize, sub, type Vec3 } from '../../math/vec3.ts';
import { type Chalet, FINISH_NAMES, type House, type Piece, type Seen, type Solid, thingSolids, troddenOn } from '../../world/chalet/index.ts';
import { WORK_VERTEX_FLOATS } from '../work-shapes.ts';
import { type Corner, isMasonry, isWooden } from './chalet-laying.ts';
import { facesOf } from './chalet-shapes.ts';

export const CHALET_MESH = { finishes: 64, seen: { fine: 0.1, small: 0.25, detail: 0.7 }, laidFrom: [1.2, 6, 26], shadeTexel: 0.04, castFrom: 0.16, spreads: 7.3, dice: 0.99 } as const;

const diceOf = ([x, y, z]: Vec3, own: number): number => {
  const mixed = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + own * 4.71) * 43758.5453;
  return mixed - Math.floor(mixed);
};

const hasOwnMeasure = (solid: Solid): boolean => solid.shape === 'block' && solid.fits === true;

function writtenInto(floats: number[], solid: Solid, dice: number, thing: number): (corners: readonly Corner[]) => void {
  const finish = FINISH_NAMES.indexOf(solid.finish) + thing * CHALET_MESH.finishes;
  const isSolid = isWooden(solid.finish);
  const slides = hasOwnMeasure(solid) || isMasonry(solid.finish) ? 0 : dice * CHALET_MESH.spreads;
  const made = finish + (isMasonry(solid.finish) ? 0 : CHALET_MESH.dice * dice);
  const write = ({ at, normal, on, grain }: Corner): void => {
    const isGrained = isSolid && grain !== undefined;
    floats.push(at[0], at[1], at[2], normal[0], normal[1], normal[2], isGrained ? grain[0] : on[0] + slides, isGrained ? grain[1] : on[1] + slides * 0.37, isGrained ? grain[2] : 0, made);
  };
  return (corners) => {
    for (let nth = 1; nth < corners.length - 1; nth++) {
      write(corners[0]!);
      write(corners[nth]!);
      write(corners[nth + 1]!);
    }
  };
}

function reachOf(floats: readonly number[]): number {
  const spans = [0, 1, 2].map((axis) => {
    let [low, high] = [Infinity, -Infinity];
    for (let at = axis; at < floats.length; at += WORK_VERTEX_FLOATS) {
      low = Math.min(low, floats[at]!);
      high = Math.max(high, floats[at]!);
    }
    return high - low;
  });
  return Math.max(...spans) / 2;
}

const isTold = (solid: Solid): boolean => {
  switch (solid.shape) {
    case 'block':
    case 'cushion': return Math.max(...solid.half) > CHALET_MESH.castFrom;
    case 'turned': return Math.max(...solid.outline.map(([radius, up]) => Math.max(radius, up))) > CHALET_MESH.castFrom;
    case 'rod': return solid.thick > 0.02;
    case 'leaf': return false;
    default: return true;
  }
};

interface LaidFor {
  readonly house: House;
  readonly among: readonly Solid[];
  readonly trodden: (at: Vec3) => number;
  readonly dice: number;
  readonly pixel: number;
  readonly thing?: number;
}

function laidInto(floats: number[], solid: Solid, { dice, thing = 0, ...laying }: LaidFor): void {
  facesOf(solid, { ...laying, own: dice, emit: writtenInto(floats, solid, dice, thing) });
}

export function castingMesh(pieces: readonly Piece[], house: House): Float32Array<ArrayBuffer> {
  const floats: number[] = [];
  const trodden = troddenOn(house);
  pieces.filter(({ seen }) => seen !== 'fine').forEach(({ solids }) => solids.filter(isTold).forEach((solid) => laidInto(floats, solid, { house, among: solids, trodden, dice: 0, pixel: CHALET_MESH.shadeTexel })));
  return new Float32Array(floats);
}

export const CHALET_LEVELS = ['whole', 'detail', 'small', 'fine', 'things'] as const;
export type ChaletLevel = (typeof CHALET_LEVELS)[number];
export type ChaletMeshes = Readonly<Record<ChaletLevel, Float32Array<ArrayBuffer>>>;

const levelOf = (reach: number, seen: Seen): ChaletLevel => {
  const { fine, small, detail } = CHALET_MESH.seen;
  if (seen === 'fine' || reach < fine) return 'fine';
  if (reach < small) return 'small';
  return reach < detail ? 'detail' : seen;
};

function joined(parts: readonly (readonly number[])[]): Float32Array<ArrayBuffer> {
  const all = new Float32Array(parts.reduce((sum, { length }) => sum + length, 0));
  let first = 0;
  for (const part of parts) {
    all.set(part, first);
    first += part.length;
  }
  return all;
}

export function piecesMesh(pieces: readonly Piece[], house: House, laidFrom: number = CHALET_MESH.laidFrom[0]): ChaletMeshes {
  const laid: Record<ChaletLevel, (readonly number[])[]> = { whole: [], detail: [], small: [], fine: [], things: [] };
  const trodden = troddenOn(house);
  const pixel = pixelFrom(laidFrom);
  const lay = (among: readonly Solid[], seen: Seen, own: (nth: number) => number, thing?: number): void => among.forEach((solid, nth) => {
    const floats: number[] = [];
    laidInto(floats, solid, { house, among, trodden, dice: diceOf(solid.at, own(nth)), pixel, ...(thing && { thing }) });
    laid[thing ? 'things' : levelOf(reachOf(floats), seen)].push(floats);
  });
  pieces.forEach(({ solids, seen }, own) => lay(solids, seen, (nth) => own + nth));
  pieces.flatMap(({ things }) => things).forEach((thing, nth) => lay(thingSolids(thing), 'detail', () => nth, nth + 1));
  return { whole: joined(laid.whole), detail: joined(laid.detail), small: joined(laid.small), fine: joined(laid.fine), things: joined(laid.things) };
}

export const chaletMesh = ({ pieces, house }: Chalet, laidFrom?: number): ChaletMeshes => piecesMesh(pieces, house, laidFrom);

export function paneMesh({ pieces }: Pick<Chalet, 'pieces'>): Float32Array<ArrayBuffer> {
  return new Float32Array(pieces.flatMap(({ panes }) => panes.flatMap(({ corners }, own) => {
    if (corners.length < 3) return [];
    const normal = normalize(cross(sub(corners[1]!, corners[0]!), sub(corners[2]!, corners[0]!)));
    return Array.from({ length: corners.length - 2 }, (_, nth) => [corners[0]!, corners[nth + 1]!, corners[nth + 2]!].flatMap((at) => [...at, ...normal, 0, 0, diceOf(corners[0]!, own), 0])).flat();
  })));
}

export function flameMesh({ pieces }: Pick<Chalet, 'pieces'>): Float32Array<ArrayBuffer> {
  return new Float32Array(pieces.flatMap(({ flames }) => flames.flatMap(({ at, wide, tall }, own) =>
    ([[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]] as const).flatMap(([side, up]) => [...at, side * wide, up * tall, 0, side, up, diceOf(at, own), 1]))));
}
