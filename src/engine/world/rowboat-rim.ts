/** @central The edge of the rowing boat as one closed line, in the boat's own metres: round the transom, up one side to the stem and down the other. A place on it is a number, the metres walked along the line, so whoever puts a hand on the boat, pushes it or leaps over its side asks here where the edge is, which way it looks and how high it stands, and a hand that moves along it follows its curve. */
import { add, mix, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { halfBeamAt, ROWBOAT, sheerAt } from './rowboat.ts';

export const BOAT_RIM = { pieces: 26, railOver: 0.021 } as const;

export interface RimPlace {
  readonly at: Vec3;
  readonly outward: Vec3;
  readonly along: Vec3;
}

export interface RimNear {
  readonly place: number;
  readonly gap: number;
}

interface Corner {
  readonly x: number;
  readonly z: number;
  readonly walked: number;
}

function outlined(): readonly Corner[] {
  const { stern, bow } = ROWBOAT;
  const side = Array.from({ length: BOAT_RIM.pieces + 1 }, (_, piece) => {
    const z = stern + (bow - stern) * Math.sin(((piece / BOAT_RIM.pieces) * Math.PI) / 2);
    return [halfBeamAt(z), z] as const;
  });
  const line = [...side, ...side.map(([x, z]) => [-x, z] as const).reverse(), side[0]!];
  let walked = 0;
  return line.map(([x, z], index) => {
    const before = line[index - 1];
    walked += before ? Math.hypot(x - before[0], z - before[1]) : 0;
    return { x, z, walked };
  });
}

const CORNERS = outlined();
export const RIM_LENGTH = CORNERS.at(-1)!.walked;

const wrapped = (place: number): number => ((place % RIM_LENGTH) + RIM_LENGTH) % RIM_LENGTH;
const outwardOf = (from: Corner, to: Corner): Vec3 => normalize([to.z - from.z, 0, from.x - to.x]);

function pieceAt(place: number): number {
  const next = CORNERS.findIndex(({ walked }) => walked > place);
  return next < 0 ? CORNERS.length - 2 : next - 1;
}

const outwardOfPiece = (piece: number): Vec3 => {
  const pieces = CORNERS.length - 1;
  const own = (piece + pieces) % pieces;
  return outwardOf(CORNERS[own]!, CORNERS[own + 1]!);
};

export const rimBetween = (from: number, to: number): number => wrapped(to - from + RIM_LENGTH / 2) - RIM_LENGTH / 2;

export function rimAt(place: number): RimPlace {
  const on = wrapped(place);
  const piece = pieceAt(on);
  const [from, to] = [CORNERS[piece]!, CORNERS[piece + 1]!];
  const share = (on - from.walked) / (to.walked - from.walked);
  const own = outwardOfPiece(piece);
  const neighbour = outwardOfPiece(share < 0.5 ? piece - 1 : piece + 1);
  const outward = normalize(mix(own, normalize(add(own, neighbour)), Math.abs(2 * share - 1)));
  const z = from.z + (to.z - from.z) * share;
  return { at: [from.x + (to.x - from.x) * share, sheerAt(z) + BOAT_RIM.railOver, z], outward, along: [-outward[2], 0, outward[0]] };
}

export function nearestRim(x: number, z: number): RimNear {
  let best: RimNear = { place: 0, gap: Infinity };
  for (let piece = 0; piece < CORNERS.length - 1; piece++) {
    const [from, to] = [CORNERS[piece]!, CORNERS[piece + 1]!];
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    const share = Math.max(0, Math.min(1, ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz)));
    const gap = Math.hypot(x - from.x - dx * share, z - from.z - dz * share);
    if (gap < best.gap) best = { place: from.walked + (to.walked - from.walked) * share, gap };
  }
  return best;
}

export const besideRim = (place: number, metres: number): Vec3 => {
  const { at, outward } = rimAt(place);
  return add([at[0], 0, at[2]], scale(outward, metres));
};
