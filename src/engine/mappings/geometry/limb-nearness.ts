/** @central How far a point is from a limb. `nearestOn` finds the closest place on its line, `besideLimb` how far outside its skin a point lies with every layer of its form counted. Whoever wants to touch a limb asks the layered collision (`limbBody`), which comes here only when it has to. */
import { dot, normalize, sub, type Vec3 } from '../../math/vec3.ts';
import { type LayeredForm, type Relief, reliefOf, type SeenBetween } from './form-grammar.ts';
import type { RingedLine } from './limb-line.ts';

export interface Nearest {
  readonly metres: number;
  readonly piece: number;
  readonly share: number;
}

export interface Beside {
  readonly outside: number;
  readonly girth: number;
  readonly toward: Vec3;
}

const FULL_TURN = 2 * Math.PI;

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

export function besideLimb(line: RingedLine, form: LayeredForm, seen: SeenBetween): (at: Vec3, from?: number, to?: number) => Beside {
  const relief = reliefOf(form, seen);
  const felt: Relief = { whole: 0, lasting: 0 };
  return (at, from, to) => {
    const { metres, piece, share } = nearestOn(line, at, from, to);
    const { at: heart, across, over, girth, along } = line.ringAt((piece + share) / (line.rings.length - 1));
    const away = sub(at, heart);
    const angle = (Math.atan2(dot(away, over), dot(away, across)) + FULL_TURN) % FULL_TURN;
    return { outside: metres - girth - relief({ angle, along, girth, stout: line.stout, own: line.own }, felt).whole, girth, toward: metres < 1e-6 ? across : normalize(away) };
  };
}
