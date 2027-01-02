/** @central A flat piece that stands out of a face: a dressed stone in a wall, a wedge of an arch, a flag of a path, a plank of a door, a strap of iron. It is an outline with straight sides, pushed out by `rise`, with an edge that is broken off by `bevel` and may lean by `tilts`. `raisedFaces` lays its top, its broken edge and its flanks, or for the middle distance, `sloped`, one slope for both; `restingFace` is all that is left of it far away: one flat face on the `level` that all pieces of a wall settle to, grown by `grows`, half the joint, so that neighbours meet. `highOn` tells how high it stands over a spot of its face, for whoever has to touch it. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';

export interface Raised {
  readonly outline: readonly Vec3[];
  readonly out: Vec3;
  readonly rise: number;
  readonly bevel: number;
  readonly tilts?: Vec3;
  readonly level?: number;
  readonly grows?: number;
}

export interface SettlingCorner {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly sinks: Vec3;
  readonly rests: Vec3;
  readonly height: number;
}

type LayFace = (corners: readonly SettlingCorner[]) => void;

const LEANS_OUT = 0.35;

const middleOf = (outline: readonly Vec3[]): Vec3 => scale(outline.reduce(add), 1 / outline.length);
const next = (nth: number, count: number): number => (nth + 1) % count;

interface Edged {
  readonly outward: readonly Vec3[];
  readonly round: readonly Vec3[];
  readonly mitres: readonly Vec3[];
}

function edgesOf({ outline, out }: Raised): Edged {
  const count = outline.length;
  const middle = middleOf(outline);
  const outward = outline.map((corner, nth): Vec3 => {
    const side = normalize(cross(sub(outline[next(nth, count)]!, corner), out));
    return dot(side, sub(corner, middle)) < 0 ? scale(side, -1) : side;
  });
  const pairs = outline.map((_, nth) => [outward[(nth + count - 1) % count]!, outward[nth]!] as const);
  return {
    outward,
    round: pairs.map(([before, after]) => normalize(add(before, after))),
    mitres: pairs.map(([before, after]) => scale(add(before, after), 1 / (1 + Math.max(-0.5, dot(before, after))))),
  };
}

const riseAt = ({ outline, rise, tilts = [0, 0, 0] }: Raised): ((at: Vec3) => number) => {
  const middle = middleOf(outline);
  return (at) => rise + dot(sub(at, middle), tilts);
};

export type RaisedEdge = 'broken' | 'sloped';

export function raisedFaces(piece: Raised, lay: LayFace, edge: RaisedEdge = 'broken'): void {
  const { outline, out, rise, bevel, tilts = [0, 0, 0], level = 0, grows = 0 } = piece;
  const { round, mitres } = edgesOf(piece);
  const high = riseAt(piece);
  const count = outline.length;
  const facing = normalize(sub(out, tilts));
  const corner = (nth: number, inward: number, up: number, normal: Vec3): SettlingCorner => {
    const foot = sub(outline[nth]!, scale(mitres[nth]!, inward));
    return { at: add(foot, scale(out, up)), normal, sinks: add(scale(out, level - up), scale(mitres[nth]!, grows)), rests: out, height: rise };
  };
  const broken = (nth: number): Vec3 => normalize(add(round[nth]!, scale(facing, LEANS_OUT)));
  const top = outline.map((at, nth) => corner(nth, bevel, high(sub(at, scale(mitres[nth]!, bevel))), facing));
  const rim = outline.map((at, nth) => corner(nth, 0, Math.max(0, high(at) - bevel), broken(nth)));
  const foot = outline.map((_, nth) => corner(nth, 0, 0, round[nth]!));
  lay(top);
  for (let nth = 0; nth < count; nth++) {
    const after = next(nth, count);
    if (edge === 'sloped') {
      lay([foot[nth]!, foot[after]!, top[after]!, top[nth]!]);
      continue;
    }
    lay([rim[nth]!, rim[after]!, top[after]!, top[nth]!]);
    lay([foot[nth]!, foot[after]!, rim[after]!, rim[nth]!]);
  }
}

export function restingFace(piece: Raised, lay: LayFace): void {
  const { outline, out, level = 0, grows = 0 } = piece;
  const { mitres } = edgesOf(piece);
  lay(outline.map((at, nth) => ({ at: add(add(at, scale(out, level)), scale(mitres[nth]!, grows)), normal: out, sinks: [0, 0, 0], rests: out, height: 0 })));
}

export function highOn(piece: Raised): (at: Vec3) => number {
  const { outline, out, bevel } = piece;
  const { outward } = edgesOf(piece);
  const high = riseAt(piece);
  return (at) => {
    const flat = sub(at, scale(out, dot(sub(at, outline[0]!), out)));
    const within = Math.min(...outline.map((corner, nth) => dot(sub(corner, flat), outward[nth]!)));
    return within < 0 ? 0 : Math.max(0, high(flat) - Math.max(0, bevel - within));
  };
}

export const sizeOf = ({ outline }: Pick<Raised, 'outline'>): number => Math.max(...outline.map((corner) => length(sub(corner, outline[0]!))));
