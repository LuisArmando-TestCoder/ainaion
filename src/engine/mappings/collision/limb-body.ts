/** @central A limb as a body, by the very formulas its skin is laid from. Rough to exact: balls round stretches of it, the plain limb with its girth and the most its form can stand out there, and then the form itself with every layer that is taller than `fine`. Only points close to the bark ever reach the last one. */
import { distanceBetween, type Vec3 } from '../../math/vec3.ts';
import { besideLimb, type LayeredForm, mostRelief, nearestOn, type Nearest, type RingedLine } from '../geometry/index.ts';
import { bounded, type LayeredBody } from './body.ts';
import { together } from './joining.ts';
import { BODY_SHAPES } from './shapes.ts';

export const LIMB_BODY = { feels: 0.002, stretch: 6 } as const;

function skinOf(line: RingedLine, form: LayeredForm): (at: Vec3, nearest: Nearest, fine: number) => number {
  const seen = { first: 0, last: 0 };
  const beside = besideLimb(line, form, seen);
  return (at, { piece }, fine) => {
    seen.first = seen.last = Math.max(LIMB_BODY.feels, fine);
    return beside(at, piece, piece + 1).outside;
  };
}

export function limbBody(line: RingedLine, form: LayeredForm): LayeredBody {
  const { rings, stout } = line;
  const skin = skinOf(line, form);
  const standsOut = rings.map(({ girth, along }) => mostRelief(form, { girth, along, stout }));
  const stretchOf = (from: number): LayeredBody => {
    const to = Math.min(rings.length - 1, from + LIMB_BODY.stretch);
    const middle = rings[Math.floor((from + to) / 2)]!.at;
    const reach = rings.slice(from, to + 1).reduce((most, { at, girth }, index) => Math.max(most, distanceBetween(at, middle) + girth + standsOut[from + index]!), 0);
    return bounded(middle, reach, (at, fine) => {
      const nearest = nearestOn(line, at, from, to);
      const { piece, share, metres } = nearest;
      const plain = metres - rings[piece]!.girth * (1 - share) - rings[piece + 1]!.girth * share;
      const most = Math.max(standsOut[piece]!, standsOut[piece + 1]!);
      if (Math.abs(plain) > most) return plain - Math.sign(plain) * most;
      return most <= fine ? plain : skin(at, nearest, fine) * BODY_SHAPES.slantsBy;
    });
  };
  return together(Array.from({ length: Math.ceil((rings.length - 1) / LIMB_BODY.stretch) }, (_, index) => stretchOf(index * LIMB_BODY.stretch)));
}
