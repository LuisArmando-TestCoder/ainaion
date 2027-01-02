/** @central How far a point is from a limb. `nearestOn` finds the closest place on its line, `besideLimb` how far outside its skin a point lies `exactly`, with every layer of its form counted, or `roughly`, never more than it is. Whoever wants to touch a limb asks the layered collision (`limbBody`), which comes here only when it has to. */
import { smoothstep } from '../../math/smoothstep.ts';
import { distanceBetween, dot, normalize, sub, type Vec3 } from '../../math/vec3.ts';
import { type LayeredForm, mostRelief, type Relief, reliefOf, type SeenBetween } from './form-grammar.ts';
import type { RingedLine } from './limb-line.ts';

export interface Nearest {
  readonly metres: number;
  readonly piece: number;
  readonly share: number;
}

export interface Beside {
  readonly outside: number;
  readonly sinks: number;
  readonly girth: number;
  readonly toward: Vec3;
}

const FULL_TURN = 2 * Math.PI;
const ROUND_ITS_HEART = 0.6;

export function nearestOn({ rings }: { readonly rings: readonly { readonly at: Vec3 }[] }, [x, y, z]: Vec3, from = 0, to = rings.length - 1): Nearest {
  let [least, piece, along] = [Infinity, from, 0];
  for (let index = Math.max(0, from); index < Math.min(rings.length - 1, to); index++) {
    const [foot, tip] = [rings[index]!.at, rings[index + 1]!.at];
    const wayX = tip[0] - foot[0];
    const wayY = tip[1] - foot[1];
    const wayZ = tip[2] - foot[2];
    const awayX = x - foot[0];
    const awayY = y - foot[1];
    const awayZ = z - foot[2];
    const share = Math.max(0, Math.min(1, (awayX * wayX + awayY * wayY + awayZ * wayZ) / Math.max(1e-9, wayX * wayX + wayY * wayY + wayZ * wayZ)));
    const squared = (awayX - wayX * share) ** 2 + (awayY - wayY * share) ** 2 + (awayZ - wayZ * share) ** 2;
    if (squared < least) [least, piece, along] = [squared, index, share];
  }
  return { metres: Math.sqrt(least), piece, share: along };
}

const STRETCH = 4;

export function nearestAlong({ rings }: { readonly rings: readonly { readonly at: Vec3 }[] }): (at: Vec3) => Nearest {
  const pieces = rings.length - 1;
  const places = Float64Array.from(rings.flatMap(({ at }) => at));
  const stretches = Array.from({ length: Math.ceil(pieces / STRETCH) }, (_, nth) => {
    const [from, to] = [nth * STRETCH, Math.min(pieces, (nth + 1) * STRETCH)];
    const middle = rings[(from + to) >> 1]!.at;
    return { from, to, middle, reach: rings.slice(from, to + 1).reduce((most, { at }) => Math.max(most, distanceBetween(at, middle)), 0) };
  });
  const beyond = new Float64Array(stretches.length);
  return (at) => {
    const [x, y, z] = at;
    let first = 0;
    for (let nth = 0; nth < stretches.length; nth++) {
      const { middle, reach } = stretches[nth]!;
      beyond[nth] = Math.hypot(x - middle[0], y - middle[1], z - middle[2]) - reach;
      if (beyond[nth]! < beyond[first]!) first = nth;
    }
    let [least, piece, along] = [Infinity, 0, 0];
    for (let turn = 0; turn < stretches.length; turn++) {
      const nth = turn === 0 ? first : turn <= first ? turn - 1 : turn;
      if (beyond[nth]! > 0 && beyond[nth]! ** 2 > least) continue;
      const { from, to } = stretches[nth]!;
      for (let index = from; index < to; index++) {
        const foot = index * 3;
        const wayX = places[foot + 3]! - places[foot]!;
        const wayY = places[foot + 4]! - places[foot + 1]!;
        const wayZ = places[foot + 5]! - places[foot + 2]!;
        const awayX = x - places[foot]!;
        const awayY = y - places[foot + 1]!;
        const awayZ = z - places[foot + 2]!;
        const share = Math.max(0, Math.min(1, (awayX * wayX + awayY * wayY + awayZ * wayZ) / Math.max(1e-9, wayX * wayX + wayY * wayY + wayZ * wayZ)));
        const squared = (awayX - wayX * share) ** 2 + (awayY - wayY * share) ** 2 + (awayZ - wayZ * share) ** 2;
        if (squared < least) {
          least = squared;
          piece = index;
          along = share;
        }
      }
    }
    return { metres: Math.sqrt(least), piece, share: along };
  };
}

export interface LimbBeside {
  readonly nearest: (at: Vec3, from?: number, to?: number) => Nearest;
  readonly roughly: (nearest: Nearest) => number;
  readonly exactly: (at: Vec3, nearest: Nearest) => Beside;
}

export function besideLimb(line: RingedLine, form: LayeredForm, seenAt: (at: Vec3) => SeenBetween): LimbBeside {
  const reliefs: ReturnType<typeof reliefOf>[] = [];
  const felt: Relief = { whole: 0, lasting: 0 };
  const most = line.rings.map(({ girth, along }) => girth + mostRelief(form, { girth, along, stout: line.stout }));
  return {
    nearest: (at, from, to) => nearestOn(line, at, from, to),
    roughly: ({ metres, piece }) => metres - Math.max(most[piece]!, most[piece + 1]!),
    exactly: (at, { metres, piece, share }) => {
      const relief = (reliefs[piece] ??= reliefOf(form, seenAt(line.rings[piece]!.at)));
      const { at: heart, across, over, girth, along } = line.ringAt((piece + share) / (line.rings.length - 1));
      const away = sub(at, heart);
      const [aside, above] = [dot(away, across), dot(away, over)];
      const angle = (Math.atan2(above, aside) + FULL_TURN) % FULL_TURN;
      const stands = smoothstep(0, ROUND_ITS_HEART * girth, Math.hypot(aside, above));
      const { whole, lasting } = relief({ angle, along, girth, stout: line.stout, own: line.own }, felt);
      return { outside: metres - girth - whole * stands, sinks: (whole - lasting) * stands, girth, toward: metres < 1e-6 ? across : normalize(away) };
    },
  };
}
